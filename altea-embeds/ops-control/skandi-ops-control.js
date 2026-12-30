
    const STATE = {
      zoomLevel: 7.5,
      currentDateOffset: 0, // days from start
      rosterCollapsed: false,
      filtersCollapsed: false,
      editMode: false,
      markTitles: false,
      selectedCrewId: null,
      selectedActId: null,
      initialized: false,
      loading: true,
      bootstrapRequestAt: 0,
      lastSyncAt: null,
      windowStart: new Date().toISOString(),
      currentUser: {},
      bases: [],
      roles: [],
      openTime: [],
      pendingActions: new Map(),
      filters: { 
        search: '', 
        base: [],
        role: [], 
        compliance: ['Legal', 'Warning', 'Violation'],
        activities: ['flight', 'duty', 'sby', 'rest', 'vacation', 'disrupted'] 
      },
      
      auditLog: [],

      crewData: [],

      vacations: [],
      myRosterRequests: [],
      trades: [],
      logistics: [],
      transport: { available: false, vehicles: [], assignments: [], suppliers: [], staff: [] },
      transportEdit: null,
      messages: [],
      jurisdictions: {}
    };

    const OPS_SOURCE = 'SKANDI_OPS_CONTROL';
    const OPS_PARENT = 'SKANDI_WIX_PARENT';

    const asArray = value => Array.isArray(value) ? value : [];
    const asObject = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const idOf = value => String(value ?? '').trim();
    const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[char]));

    function postToWix(type, payload = {}) {
      window.parent.postMessage({ source: OPS_SOURCE, type, payload }, '*');
    }

    function applyMasterConfig(config) {
      const logo = document.getElementById('masterAlteaLogo');
      if (!logo) return;
      logo.removeAttribute('src');
      logo.dataset.masterLogo = '[LEAVE_PLACEHOLDER]';
      logo.hidden = true;
    }

    function setSyncState(label, status = '') {
      const element = document.getElementById('syncState');
      if (!element) return;
      element.textContent = label;
      element.className = `ops-sync sync-state ${status}`.trim();
    }

    function requestBootstrap(reason = 'INITIAL_LOAD') {
      STATE.loading = true;
      const requestedAt = Date.now();
      STATE.bootstrapRequestAt = requestedAt;
      setSyncState('Syncing');
      postToWix('OPS_BOOTSTRAP_REQUEST', {
        reason,
        planningStart:STATE.planner?.start(),
        windowStart: STATE.windowStart,
        dateOffset: STATE.currentDateOffset
      });
      window.setTimeout(() => {
        if (!STATE.loading || STATE.bootstrapRequestAt !== requestedAt) return;
        STATE.loading=false;
        STATE.planner?.offline();
        setSyncState('Offline', 'error');
        showToast('OPS data did not arrive from the Wix page bridge.', 'error');
      }, 15000);
    }

    function dispatchAction(action, payload = {}, successMessage = '') {
      const requestId = `OPS-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      STATE.pendingActions.set(requestId, { action, successMessage });
      setSyncState('Saving');
      postToWix('OPS_ACTION', { requestId, action, payload: {windowStart:STATE.windowStart,planningStart:STATE.planner?.start(),...payload} });
      window.setTimeout(() => {
        if (!STATE.pendingActions.has(requestId)) return;
        STATE.pendingActions.delete(requestId);
        setSyncState('Error', 'error');
        if (action==='PUBLISH_OPS_PLAN') return STATE.planner?.finish(requestId,null);
        if ((action.startsWith('SAVE_TRANSPORT_') || action==='APPROVE_TRANSPORT_NO_HOST')) transportError(action, 'OPS did not confirm the change. Refresh before retrying.');
        if(action==='ALLOCATE_TRANSPORT_DEMAND')requestBootstrap('ALLOCATION_TIMEOUT_RECONCILE');
        else showToast('OPS did not confirm the change. Refresh before retrying.', 'error');
      }, 20000);
      return requestId;
    }

    function hoursFromWindow(value) {
      if (Number.isFinite(Number(value))) return Number(value);
      const timestamp = Date.parse(value);
      const windowStart = Date.parse(STATE.windowStart);
      return Number.isFinite(timestamp) && Number.isFinite(windowStart) ? (timestamp - windowStart) / 3600000 : 0;
    }

    function normalizeActivity(row) {
      const startH = hoursFromWindow(row.startH ?? row.start_h ?? row.startAt ?? row.start_at);
      const explicitDuration = Number(row.durH ?? row.durationHours ?? row.duration_hours);
      const endH = hoursFromWindow(row.endAt ?? row.end_at);
      return {
        id: idOf(row.id ?? row.assignmentId ?? row.assignment_id),
        sourceId: idOf(row.sourceId ?? row.source_id ?? row.id ?? row.assignmentId ?? row.assignment_id),
        sourceTable: String(row.sourceTable ?? row.source_table ?? ''),
        type: String(row.type ?? row.activityType ?? row.activity_type ?? 'duty').toLowerCase(),
        label: String(row.label ?? row.reference ?? row.title ?? ''),
        startH,
        durH: Number.isFinite(explicitDuration) ? explicitDuration : Math.max(0.25, endH - startH),
        status: String(row.status ?? 'PENDING').toUpperCase(),
        isCalloutCandidate: Boolean(row.isCalloutCandidate ?? row.is_callout_candidate)
      };
    }

    function normalizeCrew(row, assignments) {
      const agentId = idOf(row.agentId ?? row.agent_id ?? row.skId ?? row.sk_id ?? row.id);
      const staffAssignments = assignments.filter(item =>
        idOf(item.agentId ?? item.agent_id ?? item.skId ?? item.sk_id ?? item.staffId ?? item.staff_id) === agentId
      );
      const activities = asArray(row.acts ?? row.activities ?? row.assignments).concat(staffAssignments).map(normalizeActivity);
      const primaryActivity = activities.find(item => !['COMPLETED', 'CANCELED'].includes(item.status)) ?? activities[0];
      return {
        id: agentId,
        agentId,
        name: String(row.name ?? row.fullName ?? row.full_name ?? [row.firstName ?? row.first_name, row.lastName ?? row.last_name].filter(Boolean).join(' ') ?? ''),
        assigned: String(row.assigned ?? row.currentAssignment ?? row.current_assignment ?? primaryActivity?.label ?? '—'),
        base: String(row.baseCode ?? row.base_code ?? row.base ?? row.seeuor ?? '—'),
        badge: String(row.badge ?? 'gray'),
        role: String(row.roleName ?? row.role_name ?? row.role ?? '—'),
        alert: String(row.alert ?? ''),
        checkin: String(row.checkin ?? row.checkInStatus ?? row.check_in_status ?? 'gray'),
        acts: activities,
        ftl: {
          d7: Number(row.ftl?.d7 ?? row.hours7Days ?? row.hours_7_days ?? 0),
          f28: Number(row.ftl?.f28 ?? row.hours28Days ?? row.hours_28_days ?? 0),
          f365: Number(row.ftl?.f365 ?? row.hours365Days ?? row.hours_365_days ?? 0)
        }
      };
    }

    function normalizeVacation(row) {
      const start = row.startDate ?? row.start_date ?? '';
      const end = row.endDate ?? row.end_date ?? '';
      const startMs = Date.parse(start);
      const endMs = Date.parse(end);
      const calculatedDays = Number.isFinite(startMs) && Number.isFinite(endMs)
        ? Math.floor((endMs - startMs) / 86400000) + 1
        : 0;
      return {
        id: idOf(row.id ?? row.requestId ?? row.request_id),
        sourceId: idOf(row.sourceId ?? row.source_id ?? row.id),
        staffId: idOf(row.agentId ?? row.agent_id ?? row.staffId ?? row.staff_id),
        name: String(row.name ?? row.staffName ?? row.staff_name ?? ''),
        base: String(row.baseCode ?? row.base_code ?? row.base ?? ''),
        period: String(row.period ?? [start, end].filter(Boolean).join(' to ')),
        days: Number(row.days ?? row.durationDays ?? row.duration_days ?? calculatedDays),
        status: String(row.status ?? 'PENDING REVIEW').toUpperCase().replaceAll('_', ' ')
      };
    }

    function normalizeMyRosterRequest(row) {
      return {
        id: idOf(row.id ?? row.requestId ?? row.request_id),
        sourceId: idOf(row.sourceId ?? row.source_id ?? row.id),
        employeeId: idOf(row.employeeId ?? row.employee_id),
        name: String(row.name ?? row.staffName ?? row.staff_name ?? ''),
        base: String(row.base ?? row.baseCode ?? row.base_code ?? ''),
        type: String(row.type ?? row.requestType ?? row.request_type ?? 'STAFF REQUEST').toUpperCase().replaceAll('_', ' '),
        period: String(row.period ?? ''),
        summary: String(row.summary ?? row.details ?? row.notes ?? ''),
        status: String(row.status ?? 'PENDING').toUpperCase().replaceAll('_', ' '),
        submittedAt: String(row.submittedAt ?? row.createdAt ?? row.created_at ?? '')
      };
    }

    function normalizeTrade(row) {
      return {
        id: idOf(row.id ?? row.tradeId ?? row.trade_id),
        sourceId: idOf(row.sourceId ?? row.source_id ?? row.id),
        crewA: String(row.crewA ?? row.staffAName ?? row.staff_a_name ?? row.requesterName ?? row.requester_name ?? ''),
        crewB: String(row.crewB ?? row.staffBName ?? row.staff_b_name ?? row.counterpartyName ?? row.counterparty_name ?? ''),
        details: String(row.details ?? row.exchangeDetails ?? row.exchange_details ?? ''),
        status: String(row.status ?? 'PENDING').toUpperCase()
      };
    }

    function normalizeLogistics(row) {
      return {
        id: idOf(row.id ?? row.logisticsId ?? row.logistics_id ?? row.reference),
        name: String(row.name ?? row.staffName ?? row.staff_name ?? ''),
        loc: String(row.loc ?? row.location ?? ''),
        supplier: String(row.supplier ?? row.supplierName ?? row.supplier_name ?? ''),
        dates: String(row.dates ?? row.serviceDates ?? row.service_dates ?? ''),
        status: String(row.status ?? 'PENDING').toUpperCase()
      };
    }

    function normalizeMessage(row) {
      return {
        id: idOf(row.id ?? row.messageId ?? row.message_id),
        time: String(row.time ?? row.sentAt ?? row.sent_at ?? ''),
        recipient: String(row.recipient ?? row.recipientName ?? row.recipient_name ?? ''),
        channel: String(row.channel ?? ''),
        subject: String(row.subject ?? ''),
        status: String(row.status ?? row.deliveryStatus ?? row.delivery_status ?? 'PENDING').toUpperCase(),
        read: String(row.read ?? row.readStatus ?? row.read_status ?? 'UNREAD').toUpperCase()
      };
    }

    function normalizeAudit(row) {
      return {
        id: idOf(row.id ?? row.auditId ?? row.audit_id),
        time: String(row.time ?? row.createdAt ?? row.created_at ?? ''),
        action: String(row.action ?? row.eventType ?? row.event_type ?? ''),
        details: String(row.details ?? row.description ?? ''),
        status: String(row.status ?? 'SUCCESS').toUpperCase()
      };
    }

    function normalizeJurisdictions(value) {
      if (!Array.isArray(value)) return asObject(value);
      return value.reduce((result, row) => {
        const code = idOf(row.baseCode ?? row.base_code ?? row.code ?? row.id);
        if (!code) return result;
        result[code] = {
          name: String(row.name ?? row.title ?? code),
          maxDuty7: Number(row.maxDuty7 ?? row.max_duty_7 ?? row.maxHours7Days ?? row.max_hours_7_days ?? 0),
          maxFlight28: Number(row.maxFlight28 ?? row.max_flight_28 ?? row.maxHours28Days ?? row.max_hours_28_days ?? 0),
          maxFlight365: Number(row.maxFlight365 ?? row.max_flight_365 ?? row.maxHours365Days ?? row.max_hours_365_days ?? 0),
          minRest: Number(row.minRest ?? row.min_rest ?? row.minimumRestHours ?? row.minimum_rest_hours ?? 0),
          annualVacation: Number(row.annualVacation ?? row.annual_vacation ?? row.annualVacationDays ?? row.annual_vacation_days ?? 0)
        };
        return result;
      }, {});
    }

    function applyBootstrap(rawPayload) {
      const reportAccess=document.getElementById("opsReportAccess");
      if (reportAccess) {
        reportAccess.hidden=rawPayload?.canOpenReports!==true;
        document.getElementById("opsReportForms").onclick=()=>postToWix("OPS_OPEN_REPORTS");
      }
      const payload = asObject(rawPayload?.bootstrap ?? rawPayload?.data ?? rawPayload);
      const assignments = asArray(payload.assignments);
      const staff = asArray(payload.staff ?? payload.crewData ?? payload.employees);
      STATE.windowStart = payload.windowStart ?? payload.window_start ?? payload.window?.startAt ?? STATE.windowStart;
      STATE.crewData = staff.map(row => normalizeCrew(asObject(row), assignments));
      STATE.vacations = asArray(payload.vacations ?? payload.vacationRequests).map(row => normalizeVacation(asObject(row)));
      STATE.myRosterRequests = asArray(payload.myRosterRequests).map(row => normalizeMyRosterRequest(asObject(row)));
      STATE.trades = asArray(payload.tripTrades ?? payload.trades).map(row => normalizeTrade(asObject(row)));
      STATE.logistics = asArray(payload.logistics).map(row => normalizeLogistics(asObject(row)));
      STATE.transport = asObject(payload.transport);
      STATE.planner?.sync(payload.planning);
      STATE.messages = asArray(payload.messages).map(row => normalizeMessage(asObject(row)));
      STATE.auditLog = asArray(payload.auditLog ?? payload.audit).map(row => normalizeAudit(asObject(row)));
      STATE.openTime = asArray(payload.openTime ?? payload.open_time);
      STATE.currentUser = asObject(payload.currentUser ?? payload.user ?? payload.profile);
      STATE.jurisdiction = String(payload.jurisdiction ?? STATE.jurisdiction ?? '');
      STATE.bases = asArray(payload.bases);
      STATE.roles = asArray(payload.roles);
      STATE.jurisdictions = normalizeJurisdictions(payload.jurisdictions);
      STATE.lastSyncAt = payload.syncedAt ?? payload.synced_at ?? new Date().toISOString();
      STATE.loading = false;
      STATE.initialized = true;
      hydrateFilters();
      hydrateProfile();
      renderApp();
      setSyncState('Live', 'ready');
      sendHeight();
    }

    function hydrateFilters() {
      const baseCodes = STATE.bases.length
        ? STATE.bases.map(base => idOf(base.code ?? base.baseCode ?? base.base_code ?? base.id)).filter(Boolean)
        : [...new Set(STATE.crewData.map(crew => crew.base).filter(Boolean))];
      const roles = STATE.roles.length
        ? STATE.roles.map(role => String(role.name ?? role.roleName ?? role.role_name ?? role.code ?? role.id ?? '')).filter(Boolean)
        : [...new Set(STATE.crewData.map(crew => crew.role).filter(Boolean))];
      STATE.filters.base = baseCodes;
      STATE.filters.role = roles;
      const baseContainer = document.getElementById('baseFilterContent');
      const roleContainer = document.getElementById('roleFilterContent');
      if (baseContainer) baseContainer.innerHTML = baseCodes.length
        ? baseCodes.map(code => `<label class="checkbox-row"><input type="checkbox" value="${escapeHtml(code)}" class="filter-base" checked onchange="handleFilterChange()"> <span>${escapeHtml(code)}</span></label>`).join('')
        : '<div class="empty-state">No bases available</div>';
      if (roleContainer) roleContainer.innerHTML = roles.length
        ? roles.map(role => `<label class="checkbox-row"><input type="checkbox" value="${escapeHtml(role)}" class="filter-role" checked onchange="handleFilterChange()"> <span>${escapeHtml(role)}</span></label>`).join('')
        : '<div class="empty-state">No roles available</div>';
    }

    function hydrateProfile() {
      const user = STATE.currentUser;
      const setValue = (id, value) => { const element = document.getElementById(id); if (element) element.value = value ?? ''; };
      setValue('profileAgentId', user.agentId ?? user.agent_id ?? user.skId ?? user.sk_id);
      setValue('profileFullName', user.fullName ?? user.full_name ?? user.name);
      setValue('profileRole', user.roleName ?? user.role_name ?? user.role);
      setValue('profileEmail', user.email);
      const settings = asObject(user.settings ?? STATE.settings);
      if (settings.theme === 'light') document.body.classList.add('theme-high-contrast');
      else document.body.classList.remove('theme-high-contrast');
    }

    window.addEventListener('message', event => {
      if (event.source !== window.parent) return;
      const message = asObject(event.data);
      if (message.source && message.source !== OPS_PARENT) return;
      if (message.type === 'SKANDI_MASTER_CONFIG') {
        applyMasterConfig(message.payload);
        return;
      }
      if (message.type === 'OPS_BOOTSTRAP' || message.type === 'OPS_STATE') {
        applyBootstrap(message.payload);
        return;
      }
      if (message.type === 'OPS_REFRESH') {
        requestBootstrap('HOST_REFRESH');
        return;
      }
      if (message.type === 'OPS_ACTION_RESULT') {
        const payload = asObject(message.payload);
        const pending = STATE.pendingActions.get(payload.requestId);
        if(!pending) return;
        STATE.pendingActions.delete(payload.requestId);
        if(pending.action==='PUBLISH_OPS_PLAN')return STATE.planner?.finish(payload.requestId,payload);
        if (payload.ok === false) {
          setSyncState('Error', 'error');
          if ((pending?.action?.startsWith('SAVE_TRANSPORT_') || pending?.action==='APPROVE_TRANSPORT_NO_HOST')) transportError(pending.action, payload.error?.message ?? payload.message ?? 'Operation failed.');
          else {showToast(payload.error?.message ?? payload.message ?? 'Operation failed.', 'error');if(pending?.action==='ALLOCATE_TRANSPORT_DEMAND')renderFleetPlanner();}
          return;
        }
        closeModal(false);
        if (pending?.successMessage) showToast(pending.successMessage, 'success');
        if (payload.bootstrap || payload.data || payload.staff) applyBootstrap(payload.bootstrap ?? payload.data ?? payload);
        else requestBootstrap('ACTION_COMPLETE');
        return;
      }
      if (message.type === 'OPS_ERROR') {
        const requestId = message.payload?.requestId;
        const pending = STATE.pendingActions.get(requestId);
        if (requestId) STATE.pendingActions.delete(requestId);
        if(pending?.action==='PUBLISH_OPS_PLAN')return STATE.planner?.finish(requestId,{ok:false,message:message.payload?.message});
        if(!requestId)STATE.planner?.offline();
        STATE.loading = false;
        setSyncState('Error', 'error');
        if ((pending?.action?.startsWith('SAVE_TRANSPORT_') || pending?.action==='APPROVE_TRANSPORT_NO_HOST')) transportError(pending.action, message.payload?.message ?? 'Operation failed.');
        else {showToast(message.payload?.message ?? 'OPS synchronization failed.', 'error');if(pending?.action==='ALLOCATE_TRANSPORT_DEMAND')renderFleetPlanner();}
      }
    });

    document.documentElement.style.setProperty('--hour-px', `${STATE.zoomLevel}px`);

    function renderApp() {
      const rosterBody = document.getElementById('rosterBody');
      const ganttRowsContainer = document.getElementById('ganttRowsContainer');
      const ganttHeader = document.getElementById('ganttHeader');
      const alertBadge = document.getElementById('alertBadge');
      
      if(rosterBody) rosterBody.innerHTML = ''; 
      if(ganttRowsContainer) ganttRowsContainer.innerHTML = '';
      hidePopover();
      hideContextMenu();

      if(ganttHeader) {
        const start = new Date(STATE.windowStart);
        start.setUTCDate(start.getUTCDate() + STATE.currentDateOffset);
        const formatter = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
        ganttHeader.innerHTML = Array.from({ length: 8 }, (_, index) => {
          const day = new Date(start);
          day.setUTCDate(day.getUTCDate() + index);
          return `<div class="gantt-day-col">${escapeHtml(formatter.format(day))}</div>`;
        }).join('');
      }

      const filteredData = STATE.crewData.filter(crew => {
        const matchSearch = crew.name.toLowerCase().includes(STATE.filters.search) || crew.role.toLowerCase().includes(STATE.filters.search) || crew.base.toLowerCase().includes(STATE.filters.search);
        const matchRole = STATE.filters.role.length === 0 || STATE.filters.role.includes(crew.role);
        const matchBase = STATE.filters.base.length === 0 || STATE.filters.base.includes(crew.base);

        const jRules = STATE.jurisdictions[crew.base] || {};
        const p7 = jRules.maxDuty7 ? (crew.ftl.d7 / jRules.maxDuty7) * 100 : 0;
        const p28 = jRules.maxFlight28 ? (crew.ftl.f28 / jRules.maxFlight28) * 100 : 0;
        const p365 = jRules.maxFlight365 ? (crew.ftl.f365 / jRules.maxFlight365) * 100 : 0;

        let compStatus = 'Legal';
        if (p7 > 100 || p28 > 100 || p365 > 100) compStatus = 'Violation';
        else if (p7 > 90 || p28 > 90 || p365 > 90 || crew.alert === 'warn' || crew.acts.some(a => a.type === 'disrupted')) compStatus = 'Warning';

        const matchComp = STATE.filters.compliance.includes(compStatus);
        return matchSearch && matchRole && matchBase && matchComp;
      });

      filteredData.forEach(crew => {
        if(!rosterBody || !ganttRowsContainer) return;
        const rRow = document.createElement('div');
        rRow.className = 'roster-row';
        rRow.dataset.crewId = crew.id;
        
        let alertIcon = '';
        if (crew.alert === 'danger') alertIcon = '<span class="alert-icon">▲</span>';
        if (crew.alert === 'warn') alertIcon = '<span class="alert-icon alert-warn">▲</span>';
        let nameTitle = STATE.markTitles && crew.role === 'Driver' ? `[DRV] ${crew.name}` : crew.name;

        rRow.innerHTML = `
          <div class="col-icon"><div class="crew-icon">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="1.2em" height="1.2em">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/>
            </svg>
          </div></div>
          <div class="col-ci"><div class="checkin-dot ${crew.checkin}"></div></div>
          <div class="col-name" title="${escapeHtml(nameTitle)}">${escapeHtml(nameTitle)} ${alertIcon}</div>
          <div class="col-flight"><span class="flight-tag ${escapeHtml(crew.badge)}">${escapeHtml(crew.assigned)}</span></div>
          <div class="col-role">${escapeHtml(crew.role)}</div>
          <div class="col-cost">${escapeHtml(crew.base)}</div>
        `;
        rosterBody.appendChild(rRow);

        const gRow = document.createElement('div');
        gRow.className = 'gantt-row';
        gRow.dataset.crewId = crew.id;

        crew.acts.forEach(act => {
          if (!STATE.filters.activities.includes(act.type)) return;

          const bar = document.createElement('div');
          bar.className = `activity-bar bg-${act.type}`;
          if (act.type === 'sby' && act.isCalloutCandidate) bar.classList.add('standby-pulse');
          
          bar.style.left = `calc(var(--hour-px) * ${act.startH})`;
          bar.style.width = `calc(var(--hour-px) * ${act.durH})`;
          bar.textContent = act.label;

          bar.addEventListener('click', (e) => handleBarClick(e, crew, act));
          
          gRow.appendChild(bar);
        });

        [rRow, gRow].forEach(el => {
          el.addEventListener('mouseenter', () => highlightRow(crew.id, true));
          el.addEventListener('mouseleave', () => highlightRow(crew.id, false));
        });

        ganttRowsContainer.appendChild(gRow);
      });

      const hasAlerts = transportMonitorUnavailable() || asArray(STATE.transport.alerts).length>0 || STATE.crewData.some(c => c.acts.some(a => a.type === 'disrupted') || c.alert === 'danger');
      if(alertBadge) alertBadge.style.display = hasAlerts ? 'block' : 'none';

      if (STATE.initialized && filteredData.length === 0 && rosterBody) {
        rosterBody.innerHTML = '<div class="empty-state">No staff or assignments match the current scope.</div>';
      }
      
      updateNowLine();
      renderAlertsDrawer();
      renderFTL();
      renderVacation();
      renderMyRosterRequests();
      renderTripTrades();
      renderLogistics();
      renderMessages();
      renderAudit();
      renderOpenTime();
      
      const windowStart = new Date(STATE.windowStart);
      windowStart.setUTCDate(windowStart.getUTCDate() + STATE.currentDateOffset);
      const windowEnd = new Date(windowStart);
      windowEnd.setUTCDate(windowEnd.getUTCDate() + 7);
      const formatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
      document.getElementById('dateWindowSpan').textContent = `${formatter.format(windowStart)} - ${formatter.format(windowEnd)}`;
    }

    function zoomGantt(direction) {
      if (direction === 'in') STATE.zoomLevel = Math.min(STATE.zoomLevel * 1.5, 30);
      if (direction === 'out') STATE.zoomLevel = Math.max(STATE.zoomLevel / 1.5, 3);
      document.documentElement.style.setProperty('--hour-px', `${STATE.zoomLevel}px`);
    }
    
    function zoomGanttFromSettings(val) {
      STATE.zoomLevel = parseFloat(val);
      document.documentElement.style.setProperty('--hour-px', `${STATE.zoomLevel}px`);
      showToast(`Timeline zoom updated to ${val}px/hr`);
    }
    
    function shiftDate(dir) {
      const start = new Date(STATE.windowStart);
      start.setUTCDate(start.getUTCDate() + dir);
      STATE.windowStart = start.toISOString();
      STATE.currentDateOffset = 0;
      requestBootstrap('DATE_WINDOW_CHANGED');
    }

    function saveSettings() {
      const themeVal = document.getElementById('settingTheme').value;
      if (themeVal === 'light') document.body.classList.add('theme-high-contrast');
      else document.body.classList.remove('theme-high-contrast');
      zoomGanttFromSettings(document.getElementById('settingZoom').value);
      showToast('Display settings applied for this session.', 'success');
    }

   function togglePane(pane) {
      // Define the SVGs as variables so we can swap them easily
      const svgLeft = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="1.2em" height="1.2em"><path d="M15.41 16.59L10.83 12l4.58-4.59L14 6l-6 6 6 6z"/></svg>`;
      const svgRight = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="1.2em" height="1.2em"><path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6z"/></svg>`;

      if (pane === 'roster') {
        STATE.rosterCollapsed = !STATE.rosterCollapsed;
        const p = document.getElementById('rosterPane');
        const h = p.querySelector('.pane-handle');
        if (STATE.rosterCollapsed) { p.classList.add('collapsed'); h.innerHTML = svgRight; } 
        else { p.classList.remove('collapsed'); h.innerHTML = svgLeft; }
      } else if (pane === 'filters') {
        STATE.filtersCollapsed = !STATE.filtersCollapsed;
        const p = document.getElementById('filterSidebar');
        const w = document.getElementById('filterSidebarWrapper');
        const h = w.querySelector('.pane-handle');
        if (STATE.filtersCollapsed) { p.classList.add('collapsed'); h.innerHTML = svgLeft; } 
        else { p.classList.remove('collapsed'); h.innerHTML = svgRight; }
      }
      setTimeout(() => syncScroll(document.getElementById('ganttBody'), 'horizontal'), 350);
    }

    function toggleOpenTime() {
      document.getElementById('openTimeTray').classList.toggle('open');
      requestAnimationFrame(sendHeight);
    }

    function switchView(viewId, navElement) {
      document.querySelectorAll('.nav-icon').forEach(n => n.classList.remove('active'));
      if(navElement) navElement.classList.add('active');
      else {
        const match = document.getElementById(`nav${viewId.split('-')[1].charAt(0).toUpperCase() + viewId.split('-')[1].slice(1)}`);
        if(match) match.classList.add('active');
      }
      
      document.querySelectorAll('.view-container').forEach(v => v.classList.remove('active'));
      document.getElementById(viewId).classList.add('active');
      STATE.planner?.view(viewId);
      hidePopover(); hideContextMenu();
      requestAnimationFrame(sendHeight);
    }

    function highlightRow(id, active) {
      const r = document.querySelector(`.roster-row[data-crew-id="${id}"]`);
      const g = document.querySelector(`.gantt-row[data-crew-id="${id}"]`);
      if(r) active ? r.classList.add('selected') : r.classList.remove('selected');
      if(g) active ? g.classList.add('selected') : g.classList.remove('selected');
    }

    let isSyncingLeft = false, isSyncingRight = false;
    function syncScroll(source, mode) {
      hidePopover(); hideContextMenu();
      const roster = document.getElementById('rosterBody');
      const gantt = document.getElementById('ganttBody');
      if (!roster || !gantt) return;
      if (mode === 'vertical' || mode === 'both') {
        if (source === roster && !isSyncingLeft) { isSyncingRight = true; gantt.scrollTop = roster.scrollTop; }
        else if (source === gantt && !isSyncingRight) { isSyncingLeft = true; roster.scrollTop = gantt.scrollTop; }
        isSyncingLeft = isSyncingRight = false;
      }
    }

    function updateNowLine() {
      const now = new Date();
      const start = new Date(STATE.windowStart);
      start.setUTCDate(start.getUTCDate() + STATE.currentDateOffset);
      const offsetHours = (now.getTime() - start.getTime()) / 3600000;
      const nLine = document.getElementById('nowLine');
      const nTag = document.getElementById('nowTag');
      if(nLine && nTag) {
        const visible = offsetHours >= 0 && offsetHours <= 192;
        nLine.style.display = visible ? 'block' : 'none';
        nTag.style.display = visible ? 'block' : 'none';
        nLine.style.left = `calc(var(--hour-px) * ${offsetHours})`;
        nTag.style.left = `calc(var(--hour-px) * ${offsetHours})`;
      }
    }

    function showPopover(e, crew, act) {
      if (document.getElementById('contextMenu').classList.contains('visible')) return; 
      
      document.getElementById('popTitle').innerHTML = `<span>${escapeHtml(act.label || act.type.toUpperCase())}</span><span class="j-badge ${act.status==='ON-TIME'?'green':act.status==='STANDBY'?'yellow':'red'}" style="font-size:8px">${escapeHtml(act.status)}</span>`;
      document.getElementById('popStatus').textContent = act.status;
      document.getElementById('popCrew').textContent = crew.name;
      document.getElementById('popType').textContent = act.type.toUpperCase();
      document.getElementById('popDur').textContent = `${act.durH} Hours`;

      const rect = e.target.getBoundingClientRect();
      const ganttRect = document.getElementById('ganttBody').getBoundingClientRect();
      let top = rect.bottom - ganttRect.top + document.getElementById('ganttBody').scrollTop + 5;
      let left = rect.left - ganttRect.left + document.getElementById('ganttBody').scrollLeft;

      if (left + 240 > document.getElementById('ganttBody').scrollWidth) left = left - 240 + rect.width;
      
      const popover = document.getElementById('popover');
      popover.style.top = `${top}px`;
      popover.style.left = `${left}px`;
      popover.classList.add('visible');
    }

    function hidePopover() { document.getElementById('popover').classList.remove('visible'); }

    function handleBarClick(e, crew, act) {
      e.stopPropagation();
      hidePopover();
      
      if (STATE.editMode) {
        openEditModal(crew.id, act.id);
        return;
      }

      const menu = document.getElementById('contextMenu');
      menu.innerHTML = '';
      
      const addMenuItem = (text, icon, action) => {
        const div = document.createElement('div');
        div.className = 'context-menu-item';
        div.innerHTML = `<span>${icon}</span> <span>${text}</span>`;
        div.onclick = (ev) => { ev.stopPropagation(); hideContextMenu(); action(); };
        menu.appendChild(div);
      };

      addMenuItem('Edit Assignment', '✏️', () => openEditModal(crew.id, act.id));
      if (act.type === 'sby') addMenuItem('Activate Standby', '📞', () => openStandbyModal(crew.id, act.id));
      
      menu.appendChild(document.createElement('div')).className = 'context-menu-divider';
      addMenuItem('Acknowledge Alert', '✅', () => dispatchAction('ACKNOWLEDGE_ALERT', {
        sourceId: act.sourceId,
        sourceTable: act.sourceTable,
        jurisdiction: STATE.jurisdiction
      }, 'Alert acknowledged.'));

      const rect = e.target.getBoundingClientRect();
      const ganttRect = document.getElementById('ganttBody').getBoundingClientRect();
      let top = rect.bottom - ganttRect.top + document.getElementById('ganttBody').scrollTop;
      let left = rect.left - ganttRect.left + document.getElementById('ganttBody').scrollLeft;
      
      if (left + 200 > document.getElementById('ganttBody').scrollWidth) left = left - 200 + rect.width;
      
      menu.style.top = `${top}px`;
      menu.style.left = `${left}px`;
      menu.classList.add('visible');
    }

    function hideContextMenu() { document.getElementById('contextMenu').classList.remove('visible'); }
    
    document.addEventListener('click', (e) => {
      if(!e.target.classList.contains('activity-bar')) {
        hidePopover(); hideContextMenu();
      }
    });

    function toggleEditMode() {
      STATE.editMode = !STATE.editMode;
      const btn = document.getElementById('btnEditMode');
      const badge = document.getElementById('editBadge');
      if (STATE.editMode) {
        btn.classList.add('active-toggle'); badge.style.display = 'inline-block';
        document.body.classList.add('edit-mode');
        showToast('Operation Edit Mode Enabled', 'success');
      } else {
        btn.classList.remove('active-toggle'); badge.style.display = 'none';
        document.body.classList.remove('edit-mode');
        showToast('Edit Mode Disabled');
      }
    }

    function toggleMarkTitles() {
      STATE.markTitles = !STATE.markTitles;
      const btn = document.getElementById('btnMarkTitles');
      STATE.markTitles ? btn.classList.add('active-toggle') : btn.classList.remove('active-toggle');
      renderApp();
    }

    function openEditModal(crewId, actId) {
      const crew = STATE.crewData.find(c => c.id === crewId);
      const act = crew.acts.find(a => a.id === actId);
      if (!act) return;
      STATE.selectedCrewId = crewId; STATE.selectedActId = actId;
      document.getElementById('editLabel').value = act.label;
      document.getElementById('editType').value = act.type;
      document.getElementById('editStatus').value = act.status;
      showModal('editModal');
    }

    function saveAssignment() {
      const crew = STATE.crewData.find(c => c.id === STATE.selectedCrewId);
      const act = crew?.acts.find(a => a.id === STATE.selectedActId);
      if (!crew || !act) return showToast('Assignment is no longer available.', 'error');
      dispatchAction('UPDATE_ASSIGNMENT', {
        sourceId: act.sourceId,
        sourceTable: act.sourceTable,
        label: document.getElementById('editLabel').value.trim(),
        type: document.getElementById('editType').value,
        status: document.getElementById('editStatus').value,
        jurisdiction: STATE.jurisdiction
      }, 'Assignment updated.');
    }

    function openStandbyModal(crewId, actId) {
      STATE.selectedCrewId = crewId; STATE.selectedActId = actId;
      document.getElementById('sbyFlightNum').value = '';
      showModal('standbyModal');
    }

    function executeStandbyCallout() {
      const flightNum = document.getElementById('sbyFlightNum').value.trim();
      const type = document.getElementById('sbyType').value;
      const crew = STATE.crewData.find(c => c.id === STATE.selectedCrewId);
      const act = crew?.acts.find(a => a.id === STATE.selectedActId);
      if (!crew || !act || !flightNum) return showToast('Enter an operation reference.', 'error');
      dispatchAction('ACTIVATE_STANDBY', {
        sourceId: act.sourceId,
        sourceTable: act.sourceTable,
        label: flightNum,
        activityType: type,
        jurisdiction: STATE.jurisdiction
      }, `${crew.name} assigned to ${flightNum}.`);
    }
    
    function openMessageModal() {
        if (STATE.crewData.length === 0) return showToast('No staff are available.', 'error');
        const select = document.getElementById('msgRecipientSelect');
        if(select) {
            select.innerHTML = STATE.crewData.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${escapeHtml(c.role)})</option>`).join('');
        }
        document.getElementById('msgSubject').value = '';
        document.getElementById('msgBody').value = '';
        showModal('messageModal');
    }
    
    function sendMessage() {
        showToast('Operational messaging is managed in GroupTalk.', 'error');
    }

    function openOptimizerModal() {
      const disruptions = STATE.crewData.flatMap(c => c.acts.filter(a => a.type === 'disrupted'));
      if (disruptions.length === 0) return showToast('System is stable. No conflicts to resolve.', 'success');
      
      showModal('optimizerModal');
      const consoleBox = document.getElementById('optConsole');
      const progressText = document.getElementById('optProgressText');
      const closeBtn = document.getElementById('btnOptClose');
      
      consoleBox.innerHTML = '<div class="console-line info">&gt; Optimization request sent to OPS backend…</div>';
      progressText.textContent = 'RUNNING';
      closeBtn.style.display = 'none';
      dispatchAction('OPTIMIZE', {
        windowStart: STATE.windowStart,
        dateOffset: STATE.currentDateOffset,
        jurisdiction: STATE.jurisdiction
      }, 'Optimization completed.');
    }

    function handleFilterChange() {
      STATE.filters.search = document.getElementById('searchInput').value.toLowerCase();
      STATE.filters.base = Array.from(document.querySelectorAll('.filter-base:checked')).map(c => c.value);
      STATE.filters.role = Array.from(document.querySelectorAll('.filter-role:checked')).map(c => c.value);
      STATE.filters.compliance = Array.from(document.querySelectorAll('.filter-comp:checked')).map(c => c.value);
      STATE.filters.activities = Array.from(document.querySelectorAll('.filter-act:checked')).map(c => c.value);
      renderApp();
    }

    function toggleSection(headerEl) {
      const content = headerEl.nextElementSibling;
      const icon = headerEl.querySelector('span:last-child');
      if (content.style.display === 'none') { content.style.display = 'block'; icon.textContent = '▼'; } 
      else { content.style.display = 'none'; icon.textContent = '▶'; }
    }

    function resetFilters() {
      document.getElementById('searchInput').value = '';
      document.querySelectorAll('.filter-sidebar input[type="checkbox"]').forEach(c => c.checked = true);
      handleFilterChange(); showToast('Filters Reset');
    }

    function renderFTL() {
      const tbody = document.getElementById('ftlTableBody');
      if(!tbody) return;
      if (STATE.crewData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty-state">No compliance records available.</td></tr>';
        return;
      }
      tbody.innerHTML = STATE.crewData.map(c => {
        const jRules = STATE.jurisdictions[c.base] || {};
        const rawP7 = jRules.maxDuty7 ? (c.ftl.d7 / jRules.maxDuty7) * 100 : 0;
        const rawP28 = jRules.maxFlight28 ? (c.ftl.f28 / jRules.maxFlight28) * 100 : 0;
        const rawP365 = jRules.maxFlight365 ? (c.ftl.f365 / jRules.maxFlight365) * 100 : 0;
        const p7 = Math.min(100, rawP7);
        const p28 = Math.min(100, rawP28);
        const p365 = Math.min(100, rawP365);
        
        let status = '<span class="j-badge yellow">NOT ASSESSED</span>';
        if (jRules.maxDuty7 && jRules.maxFlight28 && jRules.maxFlight365) status = '<span class="j-badge green">WITHIN REFERENCE</span>';
        if (rawP7 > 100 || rawP28 > 100 || rawP365 > 100) {
            status = '<span class="j-badge red">ABOVE REFERENCE</span>';
        } else if (p7 > 90 || p28 > 90 || p365 > 90) {
            status = '<span class="j-badge yellow">WARNING</span>';
        }

        return `<tr><td><b>${escapeHtml(c.name)}</b></td><td>${escapeHtml(c.base)}</td><td>${escapeHtml(c.role)}</td>
          <td>${c.ftl.d7}h ${jRules.maxDuty7 ? `<div class="ftl-progress-bg"><div class="ftl-progress-fg" style="width:${p7}%; background: ${p7>90?'var(--bar-disruption)':'var(--j-accent)'}"></div></div>` : ''}</td>
          <td>${c.ftl.f28}h ${jRules.maxFlight28 ? `<div class="ftl-progress-bg"><div class="ftl-progress-fg" style="width:${p28}%; background: ${p28>90?'var(--bar-disruption)':'var(--j-accent)'}"></div></div>` : ''}</td>
          <td>${c.ftl.f365}h ${jRules.maxFlight365 ? `<div class="ftl-progress-bg"><div class="ftl-progress-fg" style="width:${p365}%; background: ${p365>90?'var(--bar-disruption)':'var(--j-accent)'}"></div></div>` : ''}</td>
          <td>${escapeHtml(jRules.name ?? 'Not configured')}</td><td>${status}</td></tr>`;
      }).join('');
    }

    function renderVacation() {
      const tbody = document.getElementById('vacationTableBody');
      if(!tbody) return;
      
      window.approveVac = function(id) {
          const v = STATE.vacations.find(x => x.id === id);
          if (!v) return showToast('Vacation request is no longer available.', 'error');
          dispatchAction('APPROVE_VACATION', {
            sourceId: v.sourceId,
            requestId: v.id,
            jurisdiction: STATE.jurisdiction
          }, `Vacation ${id} approved.`);
      };

      if (STATE.vacations.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty-state">No vacation requests available.</td></tr>';
      } else {
      tbody.innerHTML = STATE.vacations.map(v => {
        const jRules = STATE.jurisdictions[v.base] || {};
        return `<tr><td><b>${escapeHtml(v.id)}</b></td><td>${escapeHtml(v.name)}</td><td>${escapeHtml(v.base)}</td><td>${escapeHtml(v.period)}</td><td>${escapeHtml(v.days)} Days</td><td>${escapeHtml(jRules.name ?? 'Not configured')}</td><td><span class="j-badge ${v.status==='APPROVED'?'green':'yellow'}">${escapeHtml(v.status)}</span></td><td>${v.status === 'PENDING REVIEW' ? `<button class="btn primary" onclick="approveVac('${escapeHtml(v.id)}')">Approve</button>` : '<span style="color:var(--j-text-muted)">Locked</span>'}</td></tr>`;
      }).join('');
      }

      const staffSelect = document.getElementById('vacStaffSelect');
      if(staffSelect) {
          staffSelect.innerHTML = STATE.crewData.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${escapeHtml(c.base)})</option>`).join('');
      }
    }

    function renderMyRosterRequests() {
      const tbody = document.getElementById('myRosterRequestsBody');
      if (!tbody) return;
      window.resolveMyRosterRequest = function(id, decision, button) {
        const request = STATE.myRosterRequests.find(item => item.id === id);
        if (!request) return showToast('Staff request is no longer available.', 'error');
        if (!['APPROVED', 'REJECTED'].includes(decision)) return;
        if (button) button.disabled = true;
        const verb = decision === 'APPROVED' ? 'approved' : 'declined';
        dispatchAction('RESOLVE_MYROSTER_REQUEST', {
          sourceId: request.sourceId,
          decision
        }, `Staff ${request.type.toLowerCase()} request ${verb}.`);
      };
      if (!STATE.myRosterRequests.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No MyRoster or EOS requests are waiting for OPS review.</td></tr>';
        return;
      }
      tbody.innerHTML = STATE.myRosterRequests.map(request => {
        const pending = ['PENDING', 'PENDING REVIEW', 'SUBMITTED', 'OPEN'].includes(request.status);
        const actions = pending
          ? `<button class="btn primary" onclick="resolveMyRosterRequest('${escapeHtml(request.id)}','APPROVED',this)">Approve</button> <button class="btn" onclick="resolveMyRosterRequest('${escapeHtml(request.id)}','REJECTED',this)">Decline</button>`
          : '<span style="color:var(--j-text-muted)">Reviewed</span>';
        return `<tr><td>${escapeHtml(request.submittedAt || '—')}</td><td><b>${escapeHtml(request.name || request.employeeId || 'Staff')}</b></td><td>${escapeHtml(request.base || '—')}</td><td>${escapeHtml(request.type)}</td><td>${escapeHtml([request.period, request.summary].filter(Boolean).join(' · ') || '—')}</td><td><span class="j-badge ${pending ? 'yellow' : request.status === 'APPROVED' ? 'green' : 'red'}">${escapeHtml(request.status)}</span></td><td>${actions}</td></tr>`;
      }).join('');
    }

    function renderTripTrades() {
      const tbody = document.getElementById('tradeTableBody');
      if(!tbody) return;

      window.approveTrade = function(id) {
          const t = STATE.trades.find(x => x.id === id);
          if (!t) return showToast('TripTrade request is no longer available.', 'error');
          dispatchAction('APPROVE_TRIP_TRADE', {
            sourceId: t.sourceId,
            requestId: t.id,
            jurisdiction: STATE.jurisdiction
          }, `Trade ${id} approved.`);
      };

      if (STATE.trades.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No TripTrade requests available.</td></tr>';
        return;
      }
      tbody.innerHTML = STATE.trades.map(t => {
        const crewAObj = STATE.crewData.find(c => c.name === t.crewA);
        const jRules = crewAObj ? (STATE.jurisdictions[crewAObj.base]?.name ?? 'Not configured') : 'Checked';
        return `<tr><td><b>${escapeHtml(t.id)}</b></td><td>${escapeHtml(t.crewA)}</td><td>${escapeHtml(t.crewB)}</td><td>${escapeHtml(t.details)}</td><td><span class="j-badge green">${escapeHtml(jRules)} · review required</span></td><td>${escapeHtml(String(t.status ?? '').replace('_', ' '))}</td><td>${t.status === 'AWAITING_OCC' ? `<button class="btn primary" onclick="approveTrade('${escapeHtml(t.id)}')">Approve</button>` : '<span style="color:var(--j-text-muted)">Processed</span>'}</td></tr>`;
      }).join('');
    }

    function renderLogistics() {
      const tbody = document.getElementById('logisticsTableBody');
      if(!tbody) return;
      renderTransport();
      
      window.toggleLogistic = function(id) {
          showToast('Logistics updates are read-only in this OPS backend.', 'error');
      }
      if (STATE.logistics.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No logistics records available.</td></tr>';
        return;
      }
      tbody.innerHTML = STATE.logistics.map(l => `<tr><td><b>${escapeHtml(l.id)}</b></td><td>${escapeHtml(l.name)}</td><td>${escapeHtml(l.loc)}</td><td>${escapeHtml(l.supplier)}</td><td>${escapeHtml(l.dates)}</td><td><span class="j-badge ${l.status==='CONFIRMED'?'green':'yellow'}">${escapeHtml(l.status)}</span></td><td><span style="color:var(--j-text-muted)">Read only</span></td></tr>`).join('');
    }


    function transportError(action, message) {
      const form = document.getElementById(action === 'SAVE_TRANSPORT_VEHICLE' ? 'transportVehicleModal' : action === 'APPROVE_TRANSPORT_NO_HOST' ? 'transportApprovalModal' : 'transportServiceModal');
      const error = form?.querySelector('.transport-error');
      if (error) error.textContent = String(message || 'The change could not be saved.');
      const button = form?.querySelector('[type="submit"]');
      if (button) button.disabled = false;
    }
    function transportMonitorUnavailable() {
      if (STATE.transport.available !== true) return false;
      const lastScan=Date.parse(STATE.transport.monitorLastScan||'');
      const age=Date.now()-lastScan;
      return !Number.isFinite(lastScan)||age<0||age>=180000;
    }
    // Fleet planning availability is advisory; existing RPCs remain the
    // authoritative writer. Unknown compliance evidence is never a green light.
    function fleetAvailability(vehicle,serviceDate,assignments,startAt='',endAt='') {
      const issues=[],status=String(vehicle?.status||'').toUpperCase();
      if(status!=='AVAILABLE')issues.push({severity:'blocked',message:status||'Vehicle status unknown'});
      for(const [field,label] of [['inspectionDue','Inspection'],['insuranceDue','Insurance']]){
        const value=String(vehicle?.[field]||'');
        if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)issues.push({severity:'review',message:label+' expiry not verified'});
        else if(value<serviceDate)issues.push({severity:'blocked',message:label+' expired'});
        else if(value===serviceDate)issues.push({severity:'review',message:label+' expires today'});
      }
      if(!Number.isInteger(Number(vehicle?.capacity))||Number(vehicle.capacity)<1)issues.push({severity:'blocked',message:'Seat capacity missing'});
      const start=Date.parse(startAt),end=Date.parse(endAt);
      const active=asArray(assignments).filter(a=>a.vehicleId===vehicle.id&&['SCHEDULED','CONFIRMED'].includes(a.status)&&Number.isFinite(Date.parse(a.startAt))&&Number.isFinite(Date.parse(a.endAt)));
      const conflicts=Number.isFinite(start)&&Number.isFinite(end)&&start<end?active.filter(a=>Date.parse(a.startAt)<end&&Date.parse(a.endAt)>start):[];
      if(conflicts.length)issues.push({severity:'blocked',message:conflicts.length+' overlapping scheduled service(s)'});
      return {state:issues.some(i=>i.severity==='blocked')?'BLOCKED':issues.length?'REVIEW':'REGISTERED AVAILABLE',issues,conflicts};
    }
    // OPS-02: derive timeline geometry from real timestamps, never demo percentages.
    const fleetPlan={date:new Date().toISOString().slice(0,10),base:'',status:'ALL',selectedId:'',scenario:null};
    function fleetWindow(date) {
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
      const start=Date.parse(date+'T00:00:00Z');
      return Number.isFinite(start)&&new Date(start).toISOString().slice(0,10)===date?{start,end:start+86400000}:null;
    }
    function fleetLaneKey(service) {
      if(service.operatorType==='THIRD_PARTY'){
        const reg=String(service.externalRegistration||service.registration||'').trim().toUpperCase();
        return reg?'external:'+service.supplierId+':'+reg:'external-service:'+service.id;
      }
      return service.vehicleId?'vehicle:'+service.vehicleId:'unassigned';
    }
    function fleetServiceIntervals(assignments,win) {
      return asArray(assignments).filter(a=>!['CANCELLED','COMPLETED'].includes(a.status)).map(a=>({...a,start:Date.parse(a.startAt),end:Date.parse(a.endAt)})).filter(a=>Number.isFinite(a.start)&&Number.isFinite(a.end)&&a.start<a.end&&a.start<win.end&&a.end>win.start);
    }
    function fleetOverlap(a,b) {return a.start<b.end&&a.end>b.start;}
    function fleetStaffIds(a) {return [...new Set([...asArray(a.staff).filter(x=>!x.status||['SCHEDULED','CONFIRMED'].includes(x.status)).map(x=>x.employeeId),a.employeeId].filter(Boolean))];}
    function fleetConflicts(service,assignments) {
      const active=asArray(assignments).filter(a=>a.id!==service.id&&['SCHEDULED','CONFIRMED','DRAFT'].includes(a.status)).map(a=>({...a,start:Date.parse(a.startAt),end:Date.parse(a.endAt)}));
      const staff=fleetStaffIds(service),key=fleetLaneKey(service);
      return active.filter(a=>Number.isFinite(a.start)&&Number.isFinite(a.end)&&a.start<a.end&&fleetOverlap(service,a)&&(key!=='unassigned'&&fleetLaneKey(a)===key||fleetStaffIds(a).some(id=>staff.includes(id))));
    }
    function fleetLayout(services,win) {
      const ends=[];
      const blocks=services.slice().sort((a,b)=>a.start-b.start||a.end-b.end||String(a.id).localeCompare(String(b.id))).map(a=>{
        let row=ends.findIndex(end=>end<=a.start);if(row<0)row=ends.length;
        ends[row]=a.end;
        const left=(Math.max(win.start,a.start)-win.start)/86400000*100,width=(Math.min(win.end,a.end)-Math.max(win.start,a.start))/86400000*100;
        return {...a,row,left,width};
      });
      return {blocks,height:Math.max(36,ends.length*30+6)};
    }
    function fleetDelayScenario(service,delay,assignments){
      if(!Number.isInteger(delay)||delay<0||delay>720||!service||!['SCHEDULED','CONFIRMED','DRAFT'].includes(service.status))return null;
      const start=Date.parse(service.startAt),end=Date.parse(service.endAt);if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end)return null;
      const revised={...service,start:start+delay*60000,end:end+delay*60000};
      return {id:service.id,revision:service.updatedAt,delay,start:revised.start,end:revised.end,conflicts:fleetConflicts(revised,assignments).map(a=>({id:a.id,label:a.label,status:a.status}))};
    }
    function fleetTime(value){const d=new Date(value);return Number.isFinite(d.getTime())?d.toISOString().replace('T',' ').slice(0,16)+'Z':'Unknown';}
    // OPS-03: proposed assignment is an isolated planning exercise, never a
    // manifest write. Demand without a canonical allocation stays unallocated.
    function fleetDemandCandidates(demand,service,vehicle,existingCount){
      if(!demand?.verifiedDatedInventory||!service||!vehicle||service.operatorType!=='OWN'||service.status!=='DRAFT')return false;
      if(demand.serviceDate!==String(service.startAt||'').slice(0,10))return false;
      // Existing service records can link an explicit booking reference. Do not
      // infer a route from similar hotel names or count every PNR passenger.
      if(!service.bookingReference||service.bookingReference!==demand.bookingReference)return false;
      const seats=Number(vehicle.capacity),count=Number(existingCount);
      return Number.isInteger(seats)&&Number.isInteger(count)&&count>=0&&count+demand.quantity<=seats;
    }
    function allocationPending(){return [...STATE.pendingActions.values()].some(x=>x.action==='ALLOCATE_TRANSPORT_DEMAND');}
    function fleetAllocationEligible(d,service,vehicle){
      return Boolean(STATE.transport.canEdit&&STATE.transport.demand?.allocationAvailable&&STATE.transport.demand?.complete&&STATE.transport.assignmentCoverageComplete!==false&&d.verifiedDatedInventory&&d.supplier==='SKANDI'&&service?.version===2&&service.operatorType==='OWN'&&['DRAFT','SCHEDULED','CONFIRMED'].includes(service.status)&&service.routeId===d.datedInventoryId&&vehicle?.status==='AVAILABLE');
    }
    function renderFleetDemand(selected,vehicleMap){
      const mount=document.getElementById('fleetDemandPanel');if(!mount)return;
      const data=STATE.transport.demand;
      if(data?.available!==true){mount.innerHTML='<p>Confirmed transfer demand unavailable. No manifest or assignment inferred.</p>';return;}
      const rows=asArray(data.items).filter(d=>d.serviceDate===fleetPlan.date||selected&&(d.allocation?.serviceId===selected.id||d.datedInventoryId&&selected.routeId===d.datedInventoryId));
      const vehicle=selected&&vehicleMap.get(selected.vehicleId),ready=data.allocationAvailable===true;
      mount.innerHTML='<h3>Confirmed transfer demand &amp; allocations</h3><p>'+escapeHtml(rows.reduce((n,d)=>n+d.quantity,0))+' booked transfer places · '+rows.length+' components (supplier service date or selected coach). '+(data.complete?'Loaded confirmed components.':'Partial result; review source coverage.')+' '+(ready?'Select a coach with the matching dated inventory route reference, then choose passengers. A draft allocation is not a published DCS manifest.':'Allocation ledger unavailable. Read-only demand; coach allocation is not established.')+'</p>'+(data.excludedCount?'<p>'+escapeHtml(data.excludedCount)+' source components excluded because booking/date/quantity could not be verified.</p>':'')+(rows.length?'<div class="transport-table"><table class="j-table"><thead><tr><th>Booking</th><th>Transfer / dated departure ID</th><th>Time</th><th>Places</th><th>Allocation</th></tr></thead><tbody>'+rows.map(d=>{
        const a=d.allocation,assigned=asArray(STATE.transport.assignments).find(x=>x.id===a?.serviceId),canRelease=ready&&STATE.transport.canEdit&&a&&selected?.id===a.serviceId&&['DRAFT','SCHEDULED','CONFIRMED'].includes(selected.status);
        const choices=!a&&fleetAllocationEligible(d,selected,vehicle)?'<fieldset><legend>Choose '+escapeHtml(d.quantity)+' passengers</legend>'+asArray(d.passengers).map(p=>'<label style="display:block"><input type="checkbox" data-allocate-pax="'+escapeHtml(d.id)+'" value="'+escapeHtml(p.id)+'"> '+escapeHtml(p.label||p.id)+'</label>').join('')+'<button class="btn primary" data-fleet-allocate="'+escapeHtml(d.id)+'" '+(allocationPending()?'disabled':'')+'>Allocate selected passengers</button></fieldset>':'';
        return '<tr><td>'+escapeHtml(d.bookingReference||'Not recorded')+'</td><td>'+escapeHtml(d.title||'Transfer')+'<br>'+escapeHtml([d.origin,d.destination].filter(Boolean).join(' → '))+'<br><small>'+escapeHtml(d.datedInventoryId||'Dated inventory link unverified')+'</small></td><td>'+escapeHtml(d.serviceTime||'Not recorded')+'</td><td>'+escapeHtml(d.quantity)+'</td><td>'+(a?escapeHtml((assigned?.label||a.serviceId)+' · '+a.quantity+' allocated · '+(assigned?.status||'Service not loaded'))+(canRelease?'<br><button class="btn" data-fleet-release="'+escapeHtml(d.id)+'" '+(allocationPending()?'disabled':'')+'>Release allocation</button>':''):choices||'Unallocated · select matching coach route')+'</td></tr>';
      }).join('')+'</tbody></table></div>':'<p>No confirmed transfer components loaded for this selection.</p>');
    }
    document.getElementById('fleetDemandPanel')?.addEventListener('click',e=>{
      const btn=e.target.closest('[data-fleet-allocate],[data-fleet-release]');if(!btn||allocationPending())return;
      const release=Boolean(btn.dataset.fleetRelease),id=btn.dataset.fleetRelease||btn.dataset.fleetAllocate,service=asArray(STATE.transport.assignments).find(a=>a.id===fleetPlan.selectedId),d=asArray(STATE.transport.demand?.items).find(a=>a.id===id);
      if(!service||!d||STATE.transport.demand?.allocationAvailable!==true||!STATE.transport.canEdit)return;
      if(release&&d.allocation?.serviceId!==service.id)return;
      const passengerIds=[...btn.closest('tr').querySelectorAll('input[data-allocate-pax]:checked')].map(x=>x.value);
      if(!release&&passengerIds.length!==d.quantity)return showToast('Select exactly '+d.quantity+' passengers.','error');
      if(release&&!confirm('Release this transfer allocation? DCS activity must be reconciled first.'))return;
      btn.disabled=true;dispatchAction('ALLOCATE_TRANSPORT_DEMAND',{serviceId:service.id,componentId:d.id,expectedUpdatedAt:service.updatedAt,passengerIds,release},release?'Allocation released.':'Passengers allocated.');
    });
    function renderFleetPlanner(){
      const t=STATE.transport,dateEl=document.getElementById('fleetPlanDate'),baseEl=document.getElementById('fleetPlanBase'),statusEl=document.getElementById('fleetPlanStatus'),summary=document.getElementById('fleetPlanSummary'),mount=document.getElementById('fleetPlanTimeline'),inspector=document.getElementById('fleetPlanInspector'),sim=document.getElementById('fleetSimResult');
      if(!mount||!dateEl||!baseEl||!statusEl||!summary||!inspector||!sim)return;
      dateEl.value=fleetPlan.date;statusEl.value=fleetPlan.status;
      const vehicles=asArray(t.vehicles),assignments=asArray(t.assignments);
      const bases=[...new Set([...vehicles.map(v=>v.baseCode),...assignments.map(a=>a.baseCode)].filter(Boolean))].sort();
      if(fleetPlan.base&&!bases.includes(fleetPlan.base))fleetPlan.base='';
      baseEl.innerHTML='<option value="">All bases</option>'+bases.map(b=>'<option value="'+escapeHtml(b)+'">'+escapeHtml(b)+'</option>').join('');baseEl.value=fleetPlan.base;
      const win=fleetWindow(fleetPlan.date);
      if(t.available!==true||!win){summary.textContent='Fleet data unavailable. Refresh OPS.';mount.innerHTML='';inspector.innerHTML='';sim.textContent='';const demandMount=document.getElementById('fleetDemandPanel');if(demandMount)demandMount.textContent='Transfer demand unavailable.';return;}
      const visibleVehicles=vehicles.filter(v=>!fleetPlan.base||v.baseCode===fleetPlan.base);
      const vehicleMap=new Map(vehicles.map(v=>[v.id,v]));
      const allServices=fleetServiceIntervals(assignments,win);
      const services=allServices.filter(a=>(!fleetPlan.base||(vehicleMap.get(a.vehicleId)?.baseCode||a.baseCode)===fleetPlan.base)&&(fleetPlan.status==='ALL'||fleetPlan.status==='DRAFT'&&a.status==='DRAFT'||fleetPlan.status==='LIVE'&&['SCHEDULED','CONFIRMED'].includes(a.status)));
      const lanes=new Map(visibleVehicles.map(v=>['vehicle:'+v.id,{label:v.name,sub:[v.registration,v.baseCode,v.capacity+' seats'].filter(Boolean).join(' · '),vehicle:v,services:[]}]));
      for(const a of services){const k=fleetLaneKey(a);if(!lanes.has(k))lanes.set(k,{label:a.operatorType==='THIRD_PARTY'?(a.externalVehicleName||a.vehicleName||'Third-party service'):(a.vehicleName||'Unassigned vehicle'),sub:a.operatorType==='THIRD_PARTY'?(a.externalRegistration||'Registration pending'):'Vehicle not in loaded register',services:[]});lanes.get(k).services.push(a);}
      const rowMarkup=[ '<div class="fleet-gantt-label"><b>Vehicle / UTC</b></div><div class="fleet-hours">'+Array.from({length:24},(_,i)=>'<span>'+String(i).padStart(2,'0')+':00</span>').join('')+'</div>' ];
      for(const lane of lanes.values()){
        const availability=lane.vehicle?fleetAvailability(lane.vehicle,fleetPlan.date,assignments):null;
        const layout=fleetLayout(lane.services,win);
        rowMarkup.push('<div class="fleet-gantt-label"><b>'+escapeHtml(lane.label)+'</b><small>'+escapeHtml(lane.sub)+'</small>'+(availability?'<small>'+escapeHtml(availability.state)+'</small>':'')+'</div><div class="fleet-track'+(availability?.state==='BLOCKED'?' blocked':'')+'" style="height:'+layout.height+'px">'+layout.blocks.map(a=>{
          const conflicts=fleetConflicts(a,assignments),title=[a.label,a.status,fleetTime(a.start),fleetTime(a.end),a.passengerCount==null?'Passenger count unknown':a.passengerCount+' passengers',conflicts.length?'Scheduling conflict':''].filter(Boolean).join(' · ');
          return '<button type="button" class="fleet-block '+(a.status==='DRAFT'?'draft ':'')+(conflicts.length?'conflict ':'')+(a.id===fleetPlan.selectedId?'selected':'')+'" style="left:'+a.left+'%;width:'+a.width+'%;top:'+(4+a.row*30)+'px" title="'+escapeHtml(title)+'" aria-label="'+escapeHtml(title)+'" data-fleet-plan-service="'+escapeHtml(a.id)+'">'+escapeHtml(a.label||a.id)+'</button>';
        }).join('')+'</div>');
      }
      summary.textContent=services.length+' service(s) · '+lanes.size+' vehicle/resource lane(s) · '+services.filter(a=>a.status==='DRAFT').length+' draft(s). Times are UTC; based on loaded OPS records only. '+(t.assignmentCoverageComplete===false?'Schedule coverage is incomplete. ':'')+'Not live GPS or certified dispatch clearance.';
      mount.innerHTML=lanes.size?'<div class="fleet-gantt">'+rowMarkup.join('')+'</div>':'<div class="empty-state">No vehicle or service records for this selection.</div>';
      const selected=assignments.find(a=>a.id===fleetPlan.selectedId);
      renderFleetDemand(selected,vehicleMap);
      if(!selected){fleetPlan.selectedId='';fleetPlan.scenario=null;inspector.textContent='Select a service block to inspect its route, load, staff and readiness.';sim.textContent='';return;}
      const vehicle=vehicleMap.get(selected.vehicleId),date=String(selected.startAt||'').slice(0,10);
      const availability=vehicle?fleetAvailability(vehicle,date,assignments.filter(a=>a.id!==selected.id),selected.startAt,selected.endAt):null;
      const conflicts=fleetConflicts({...selected,start:Date.parse(selected.startAt),end:Date.parse(selected.endAt)},assignments);
      const staffMap=new Map(asArray(t.staff).map(x=>[x.id,x.name||x.id]));
      const names=asArray(selected.staff).map(x=>(staffMap.get(x.employeeId)||x.employeeId)+' ('+x.role+')').join(', ')||staffMap.get(selected.employeeId)||selected.employeeId||'Unassigned';
      inspector.innerHTML='<b>'+escapeHtml(selected.label)+'</b> · '+escapeHtml(selected.status)+'<br>'+escapeHtml(fleetTime(selected.startAt)+' → '+fleetTime(selected.endAt))+'<br>'+escapeHtml(asArray(selected.stops).join(' → ')||'Route stops not recorded')+'<br>Load: '+escapeHtml(selected.passengerCount??'Unknown')+' / '+escapeHtml(selected.capacity??vehicle?.capacity??'Unknown')+' seats · '+escapeHtml(names)+'<br>'+escapeHtml([...asArray(selected.readiness?.issues).map(x=>x.message),...asArray(availability?.issues).map(x=>x.message),...conflicts.map(x=>'Overlap: '+x.label)].join(' · ')||'No loaded scheduling exception; verify operational readiness.')+'<div class="toolbar-actions">'+(t.canEdit?'<button class="btn" data-transport-service="'+escapeHtml(selected.id)+'">Edit service</button>':'')+'</div>';
      if(fleetPlan.scenario&&(fleetPlan.scenario.id!==selected.id||fleetPlan.scenario.revision!==selected.updatedAt))fleetPlan.scenario=null;
      // Recalculate against the current loaded schedule instead of retaining old conflicts.
      if(fleetPlan.scenario)fleetPlan.scenario=fleetDelayScenario(selected,fleetPlan.scenario.delay,assignments);
      const sc=fleetPlan.scenario;
      sim.textContent=sc?'SIMULATION ONLY · '+fleetTime(sc.start)+' → '+fleetTime(sc.end)+' · '+(sc.conflicts.length?sc.conflicts.map(x=>'Conflict: '+x.label+' ('+x.status+')').join(' · '):'No overlap in loaded services')+'. Other services remain unchanged.':'';
    }
    document.getElementById('fleetPlanDate')?.addEventListener('change',e=>{if(fleetWindow(e.target.value)){fleetPlan.date=e.target.value;fleetPlan.selectedId='';fleetPlan.scenario=null;renderFleetPlanner();}});
    document.getElementById('fleetPlanBase')?.addEventListener('change',e=>{fleetPlan.base=e.target.value;fleetPlan.selectedId='';fleetPlan.scenario=null;renderFleetPlanner();});
    document.getElementById('fleetPlanStatus')?.addEventListener('change',e=>{fleetPlan.status=e.target.value;fleetPlan.selectedId='';fleetPlan.scenario=null;renderFleetPlanner();});
    document.getElementById('fleetPlanToday')?.addEventListener('click',()=>{fleetPlan.date=new Date().toISOString().slice(0,10);fleetPlan.selectedId='';fleetPlan.scenario=null;renderFleetPlanner();});
    document.getElementById('fleetPlanTimeline')?.addEventListener('click',e=>{const b=e.target.closest('[data-fleet-plan-service]');if(b){fleetPlan.selectedId=b.dataset.fleetPlanService;fleetPlan.scenario=null;renderFleetPlanner();}});
    document.getElementById('fleetSimPreview')?.addEventListener('click',()=>{const selected=asArray(STATE.transport.assignments).find(a=>a.id===fleetPlan.selectedId),delay=Number(document.getElementById('fleetSimDelay').value);fleetPlan.scenario=fleetDelayScenario(selected,delay,STATE.transport.assignments);renderFleetPlanner();if(!fleetPlan.scenario)document.getElementById('fleetSimResult').textContent='Select a scheduled or draft service and enter a delay from 0 to 720 minutes.';});
    document.getElementById('fleetSimClear')?.addEventListener('click',()=>{fleetPlan.scenario=null;renderFleetPlanner();});
    function renderTransport() {
      const t=STATE.transport, ready=t.available===true, editable=ready&&t.canEdit===true;
      const status=document.getElementById('transportStatus');
      status.textContent=ready?(editable?'':'View only. Contact OPS management to make changes.'):(t.message||'Transport data is unavailable.');
      for (const id of ['addTransportVehicle','addTransportService']) document.getElementById(id).disabled=!editable;
      const suppliers=new Map(asArray(t.suppliers).map(x=>[x.id,x.name+(x.active===false?' (inactive)':'')]));
      const staff=new Map(asArray(t.staff).map(x=>[x.id,x.name||x.id]));
      const date=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString():'—';
      const today=new Date(); const localDay=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
      const due=value=>value?`${value}${value<localDay?' (date passed)':''}`:'Not set';
      const serviceBody=document.getElementById('transportServiceBody');
      const alertText={OWN_DRIVER_MISSING_2H:'Urgent: call a standby driver',OWN_HOST_APPROVAL_REQUIRED:'OPS approval required if no Host',SUPPLIER_DETAILS_MISSING_4H:'Urgent: contact the supplier for driver and vehicle details',THIRD_PARTY_HOST_MISSING_2H:'Urgent: call a standby Host'};
      const serviceAlerts=service=>{
        const issues=asArray(service.readiness?.issues);
        const keys=new Set(issues.map(issue=>issue.key));
        return [...issues.map(issue=>[issue.message,issue.action].filter(Boolean).join(' ')),...asArray(t.alerts).filter(a=>a.serviceId===service.id&&!keys.has(a.code)).map(a=>alertText[a.code]||a.code)].join(' · ');
      };
      const lastScan=Date.parse(t.monitorLastScan||'');
      const scanAge=Date.now()-lastScan;
      status.textContent+=(status.textContent?' · ':'')+(Number.isFinite(lastScan)&&scanAge>=0&&scanAge<180000?'Alerts last checked '+new Date(lastScan).toLocaleString():'Timed alert monitor is not responding. Review services manually.');

      serviceBody.innerHTML=asArray(t.assignments).map(a=>`<tr><td><b>${escapeHtml(a.label)}</b><br>${escapeHtml(asArray(a.stops).join(' → '))}</td><td>${escapeHtml([a.vehicleName,a.registration].filter(Boolean).join(' · '))}</td><td>${escapeHtml(asArray(a.staff).map(m=>`${staff.get(m.employeeId)||m.employeeId} (${m.role})`).join(', ')||staff.get(a.employeeId)||a.employeeId||'Unassigned')}</td><td>${escapeHtml(date(a.startAt))}<br>${escapeHtml(date(a.endAt))}</td><td>${escapeHtml(a.passengerCount??'—')} / ${escapeHtml(a.capacity??'—')}</td><td>${escapeHtml(a.status)}<br>${escapeHtml(serviceAlerts(a))}${a.noHostApproved?' · No-Host approved':''}</td><td>${editable?`<button class="btn" data-transport-service="${escapeHtml(a.id)}">Edit</button>${a.version===2&&a.operatorType==='OWN'&&!asArray(a.staff).some(m=>m.role==='HOST')?`<button class="btn" data-transport-approve="${escapeHtml(a.id)}">Approve no Host</button>`:''}`:''}</td></tr>`).join('')||'<tr><td colspan="7" class="empty-state">No bus services available.</td></tr>';
      renderFleetPlanner();
      const vehicleBody=document.getElementById('transportVehicleBody');
      vehicleBody.innerHTML=asArray(t.vehicles).map(v=>`<tr><td><b>${escapeHtml(v.name)}</b></td><td>${escapeHtml(v.registration)} · ${escapeHtml(v.countryCode)}</td><td>${escapeHtml(v.baseCode)}</td><td>${escapeHtml(suppliers.get(v.supplierId)||'—')}</td><td>${escapeHtml(v.capacity)}</td><td>${escapeHtml(due(v.inspectionDue))} / ${escapeHtml(due(v.insuranceDue))}</td><td>${escapeHtml(v.status)}<br><small>${escapeHtml(fleetAvailability(v,localDay,t.assignments).state)}${fleetAvailability(v,localDay,t.assignments).issues.length?' · '+escapeHtml(fleetAvailability(v,localDay,t.assignments).issues.map(i=>i.message).join(' · ')):''}</small></td><td>${editable?`<button class="btn" data-transport-vehicle="${escapeHtml(v.id)}">Edit</button>`:''}</td></tr>`).join('')||'<tr><td colspan="8" class="empty-state">No vehicles available.</td></tr>';
    }
    document.addEventListener('click', event => {
      const service=event.target.closest('[data-transport-service]');
      const vehicle=event.target.closest('[data-transport-vehicle]');
      const approval=event.target.closest('[data-transport-approve]');
      if(service) openTransportService(service.dataset.transportService);
      if(vehicle) openTransportVehicle(vehicle.dataset.transportVehicle);
      if(approval) openTransportApproval(approval.dataset.transportApprove);
    });
    function fillSelect(id, items, selected, empty) {
      const el=document.getElementById(id);
      el.innerHTML=`<option value="">${escapeHtml(empty)}</option>`+items.map(x=>`<option value="${escapeHtml(x.id)}">${escapeHtml(x.name||x.id)}</option>`).join('');
      el.value=selected||'';
    }
    function fillForm(form, row) {
      form.reset();
      for (const field of form.elements) if (field.name && row[field.name] != null) field.value=String(row[field.name]);
      form.querySelector('.transport-error').textContent='';
      form.querySelector('[type="submit"]').disabled=false;
    }
    function localInput(value) { const d=new Date(value); if(!Number.isFinite(d.getTime()))return ''; const pad=n=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; }
    function openTransportVehicle(id='') {
      if (!STATE.transport.canEdit) return;
      const row=asArray(STATE.transport.vehicles).find(v=>v.id===id)||{}; if(id&&!row.id)return;
      STATE.transportEdit={id:row.id||'',updatedAt:row.updatedAt||''};
      const form=document.getElementById('transportVehicleModal'); fillForm(form,row);
      fillSelect('tvSupplier',asArray(STATE.transport.suppliers).map(s=>({...s,name:s.name+(s.active===false?' (inactive — choose an active supplier)':'')})),row.supplierId,'No supplier selected');
      document.getElementById('transportVehicleTitle').textContent=id?'Edit vehicle':'Add vehicle'; showModal('transportVehicleModal');
    }
    function openTransportService(id='') {
      if (!STATE.transport.canEdit) return;
      const row=asArray(STATE.transport.assignments).find(a=>a.id===id)||{}; if(id&&!row.id)return;
      STATE.transportEdit={id:row.id||'',updatedAt:row.updatedAt||''};
      const form=document.getElementById('transportServiceModal'); fillForm(form,{...row,stops:asArray(row.stops).join('\n'),startAt:localInput(row.startAt),endAt:localInput(row.endAt)});
      fillSelect('tsVehicle',asArray(STATE.transport.vehicles),row.vehicleId,'Choose a vehicle');
      fillSelect('tsSupplier',asArray(STATE.transport.suppliers).map(s=>({...s,name:s.name+(s.active===false?' (inactive)':'')})),row.supplierId,'Choose a supplier');
      for(const [element,role] of [['tsDrivers','DRIVER'],['tsHosts','HOST'],['tsOther','OTHER']]) {
        const el=document.getElementById(element), selected=new Set(asArray(row.staff).filter(m=>m.role===role).map(m=>m.employeeId));
        el.innerHTML=asArray(STATE.transport.staff).map(x=>`<option value="${escapeHtml(x.id)}">${escapeHtml(x.name||x.id)} · ${escapeHtml(x.id)}</option>`).join('');
        for(const option of el.options)option.selected=selected.has(option.value);
      }
      if(!row.timeZone)form.elements.timeZone.value=Intl.DateTimeFormat().resolvedOptions().timeZone||'';
      document.getElementById('transportLegacyNote').textContent=row.version===1&&row.employeeId?`Legacy assignment ${row.employeeId}: select this employee's role before saving.`:'';
      updateTransportOperator();
      document.getElementById('transportServiceTitle').textContent=id?'Edit bus service':'Add bus service'; showModal('transportServiceModal');
    }
    function updateTransportOperator() {
      const third=document.getElementById('tsOperator').value==='THIRD_PARTY';
      document.getElementById('tsVehicle').disabled=third;
      document.getElementById('tsSupplier').disabled=!third;
      document.getElementById('tsDrivers').disabled=third;
      for(const id of ['tsExternalVehicle','tsExternalRegistration','tsSupplierDriver','tsSupplierContact'])document.getElementById(id).disabled=!third;
    }
    document.getElementById('tsOperator').addEventListener('change',updateTransportOperator);
    function openTransportApproval(id) {
      if(!STATE.transport.canEdit)return;
      const row=asArray(STATE.transport.assignments).find(a=>a.id===id&&a.version===2&&a.operatorType==='OWN');if(!row)return;
      STATE.transportEdit={id:row.id,updatedAt:row.updatedAt};
      const form=document.getElementById('transportApprovalModal');fillForm(form,{});showModal('transportApprovalModal');
    }
    function approveTransportNoHost(event) {
      event.preventDefault();const form=event.currentTarget;if(!form.reportValidity())return;
      const note=String(form.elements.note.value||'').trim();if(!note){transportError('APPROVE_TRANSPORT_NO_HOST','Enter a reason.');return;}
      form.querySelector('.transport-error').textContent='';form.querySelector('[type="submit"]').disabled=true;
      dispatchAction('APPROVE_TRANSPORT_NO_HOST',{serviceId:STATE.transportEdit?.id||'',expectedUpdatedAt:STATE.transportEdit?.updatedAt||'',note});
    }
    function saveTransportVehicle(event) {
      event.preventDefault(); const form=event.currentTarget; if(!form.reportValidity())return;
      const values=Object.fromEntries(new FormData(form)); values.capacity=Number(values.capacity);
      values.id=STATE.transportEdit?.id||''; values.expectedUpdatedAt=STATE.transportEdit?.updatedAt||'';
      form.querySelector('.transport-error').textContent=''; form.querySelector('[type="submit"]').disabled=true;
      dispatchAction('SAVE_TRANSPORT_VEHICLE',values);
    }
    function saveTransportService(event) {
      event.preventDefault(); const form=event.currentTarget; if(!form.reportValidity())return;
      const data=new FormData(form), values=Object.fromEntries(data); const start=new Date(values.startAt), end=new Date(values.endAt);
      values.staff=[...data.getAll('drivers').map(employeeId=>({employeeId,role:'DRIVER'})),...data.getAll('hosts').map(employeeId=>({employeeId,role:'HOST'})),...data.getAll('other').map(employeeId=>({employeeId,role:'OTHER'}))]; delete values.drivers; delete values.hosts; delete values.other;
      if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||start>=end){transportError('SAVE_TRANSPORT_ASSIGNMENT','End must be after start.');return;}
      values.startAt=start.toISOString(); values.endAt=end.toISOString(); values.passengerCount=Number(values.passengerCount); values.stops=values.stops.split('\n').map(x=>x.trim()).filter(Boolean);
      values.id=STATE.transportEdit?.id||''; values.expectedUpdatedAt=STATE.transportEdit?.updatedAt||'';
      form.querySelector('.transport-error').textContent=''; form.querySelector('[type="submit"]').disabled=true;
      dispatchAction('SAVE_TRANSPORT_SERVICE_V2',values);
    }

    function renderMessages() {
      const tbody = document.getElementById('messagesTableBody');
      if(!tbody) return;
      
      window.readMsg = function(id) {
          showToast('Message receipts are managed in GroupTalk.', 'error');
      }
      if (STATE.messages.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No operational messages available.</td></tr>';
        return;
      }
      tbody.innerHTML = STATE.messages.map(m => `<tr><td>${escapeHtml(m.time)}</td><td><b>${escapeHtml(m.recipient)}</b></td><td>${escapeHtml(m.channel)}</td><td>${escapeHtml(m.subject)}</td><td><span class="j-badge green">${escapeHtml(m.status)}</span></td><td><span class="j-badge ${m.read==='READ'?'green':'red'}">${escapeHtml(m.read)}</span></td><td><span style="color:var(--j-text-muted)">Read only</span></td></tr>`).join('');
    }

    function renderBidding() {
      const tbody = document.getElementById('biddingTableBody');
      if(!tbody) return;
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Bidding data is supplied by OPS.</td></tr>';
    }

    function renderAudit() {
      const tbody = document.getElementById('auditTableBody');
      if(!tbody) return;
      if (STATE.auditLog.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-state">No audit records available.</td></tr>';
        return;
      }
      tbody.innerHTML = STATE.auditLog.map(log => `<tr><td>${escapeHtml(log.time)}</td><td><b>${escapeHtml(log.action)}</b></td><td>${escapeHtml(log.details)}</td><td><span class="j-badge green">${escapeHtml(log.status)}</span></td></tr>`).join('');
    }

    function openVacationModal() {
      if (STATE.crewData.length === 0) return showToast('No staff are available.', 'error');
      showModal('vacationModal');
    }
    function submitVacationRequest() {
      const staffSelect = document.getElementById('vacStaffSelect');
      const staffId = staffSelect.value;
      const staff = STATE.crewData.find(c => c.id === staffId);
      const startDate = document.getElementById('vacStart').value;
      const endDate = document.getElementById('vacEnd').value;
      if (!staff || !startDate || !endDate || Date.parse(endDate) < Date.parse(startDate)) {
        return showToast('Select a staff member and a valid date range.', 'error');
      }
      dispatchAction('CREATE_VACATION_REQUEST', {
        agentId: staff.agentId,
        startDate,
        endDate
      }, `Vacation requested for ${staff.name}.`);
    }

    let alertsOpen = false;
    function toggleAlerts() {
      alertsOpen = !alertsOpen;
      const drawer = document.getElementById('alertsDrawer');
      const btn = document.getElementById('btnAlerts');
      if (alertsOpen) { drawer.classList.add('open'); btn.classList.add('active'); } 
      else { drawer.classList.remove('open'); btn.classList.remove('active'); }
    }

    function renderAlertsDrawer() {
      const list = document.getElementById('alertList');
      if(!list) return;
      list.innerHTML = ''; let hasAlert = false;
      if (transportMonitorUnavailable()) {
        hasAlert=true;
        const card=document.createElement('div');card.className='alert-card warning';
        const title=document.createElement('div');title.className='alert-title';title.textContent='Bus alert monitor unavailable';
        const description=document.createElement('div');description.className='alert-desc';description.textContent='Review upcoming services manually until the timed alert monitor is restored.';
        card.append(title,description);list.appendChild(card);
      }
      const descriptions={OWN_DRIVER_MISSING_2H:'Call a standby driver immediately.',OWN_HOST_APPROVAL_REQUIRED:'Schedule a Host or approve operating without one.',SUPPLIER_DETAILS_MISSING_4H:'Contact the supplier for driver and vehicle details.',THIRD_PARTY_HOST_MISSING_2H:'Call a standby Host immediately.'};
      for(const alert of asArray(STATE.transport.alerts)) {
        hasAlert=true;
        const service=asArray(STATE.transport.assignments).find(a=>a.id===alert.serviceId),card=document.createElement('button');
        card.type='button';card.className='alert-card warning';card.style.textAlign='left';card.style.width='100%';
        const title=document.createElement('div');title.className='alert-title';title.textContent=service?.label||'Bus service';
        const description=document.createElement('div');description.className='alert-desc';description.textContent=descriptions[alert.code]||alert.code;
        card.append(title,description);card.addEventListener('click',()=>{switchView('view-logistics',document.getElementById('navLogistics'));if(service)openTransportService(service.id);});
        list.appendChild(card);
      }
      STATE.crewData.forEach(crew => {
        crew.acts.forEach(act => {
          if (act.type === 'disrupted' || (act.type === 'sby' && act.isCalloutCandidate)) {
            hasAlert = true; const isCallout = act.type === 'sby';
            const card = document.createElement('div');
            card.className = `alert-card ${isCallout ? 'warning' : ''}`;
            card.innerHTML = `<div class="alert-title">${isCallout ? 'STANDBY CALLOUT REQUIRED' : escapeHtml(act.label || 'Violation')}</div><div class="alert-desc">Staff: ${escapeHtml(crew.name)}<br>Status: ${escapeHtml(act.status)}</div><div style="font-size:10px; color:var(--j-accent);">CLICK TO RESOLVE</div>`;
            card.onclick = () => { if (window.innerWidth <= 900) toggleAlerts(); switchView('view-tracking', document.getElementById('navTracking')); document.getElementById('searchInput').value = crew.name; handleFilterChange(); if (isCallout) openStandbyModal(crew.id, act.id); };
            list.appendChild(card);
          }
        });
      });
      if (!hasAlert) list.innerHTML = '<div style="color:var(--j-text-muted); text-align:center; padding: 20px;">No active alerts. System nominal.</div>';
    }

    function toggleFiltersMobile() { document.getElementById('filterSidebarWrapper').classList.toggle('open'); }

    function showModal(id) { document.querySelectorAll('.modal').forEach(m => m.style.display = 'none'); document.getElementById('modalOverlay').classList.add('visible'); document.getElementById(id).style.display = 'block'; requestAnimationFrame(sendHeight); }
    function closeModal(shouldRender = true) { document.getElementById('modalOverlay').classList.remove('visible'); if (shouldRender) renderApp(); requestAnimationFrame(sendHeight); }
    function closeModalOnBgClick(e) { if (e.target.id === 'modalOverlay') closeModal(); }

    function showToast(message, type = 'normal') {
      const container = document.getElementById('toastContainer');
      if(!container) return;
      const toast = document.createElement('div'); toast.className = `toast ${type}`;
      toast.innerHTML = `<span>${escapeHtml(message)}</span><button onclick="this.parentElement.remove()">✕</button>`;
      container.appendChild(toast);
      setTimeout(() => { if (toast.parentElement) { toast.style.opacity = '0'; toast.style.transform = 'translateX(100%)'; setTimeout(() => toast.remove(), 300); } }, 3000);
    }

    function renderOpenTime() {
      const container = document.getElementById('openTimeTrayBody');
      if (!container) return;
      if (STATE.openTime.length === 0) {
        container.innerHTML = '<div class="empty-state">No unassigned operations.</div>';
        return;
      }
      container.innerHTML = STATE.openTime.map(item => {
        const id = idOf(item.id ?? item.operationId ?? item.operation_id);
        const reference = item.reference ?? item.label ?? item.title ?? id;
        const route = item.route ?? item.location ?? item.description ?? '';
        const time = item.startAt ?? item.start_at ?? item.time ?? '';
        return `<div class="open-flight-card" onclick="selectOpenTime('${escapeHtml(id)}')"><div class="of-flight">${escapeHtml(reference)}</div><div class="of-route">${escapeHtml([route, time].filter(Boolean).join(' • '))}</div></div>`;
      }).join('');
    }

    function selectOpenTime(operationId) {
      const item = STATE.openTime.find(row => idOf(row.id ?? row.operationId ?? row.operation_id) === operationId);
      if(item?.sourceTable==='roster_shifts' && STATE.planner?.openShift(item))return;
      showToast(item ? `Selected ${item.label ?? item.reference ?? operationId}` : 'Open operation selected.');
    }

    window.onload = () => {
      renderApp();
      postToWix('MASTER_CONFIG_REQUEST', { purpose: 'ALTEA_LOGO' });
      postToWix('OPS_READY', {
        version: 'V12-OPS-CONTROL-2026.10.14',
        contractVersion: 2,
        canonicalStaffId: 'agentId'
      });
      requestBootstrap('INITIAL_LOAD');
      setInterval(updateNowLine, 60000); // update now line every minute
      setInterval(() => { if (!STATE.loading && STATE.pendingActions.size === 0 && document.visibilityState === 'visible') requestBootstrap('PERIODIC_SYNC'); }, 60000);
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || !STATE.lastSyncAt) return;
      if (Date.now() - Date.parse(STATE.lastSyncAt) > 60000) requestBootstrap('VISIBILITY_RESUME');
    });
  // V12 APP_VIEWPORT_ALTEA: Wix owns the fixed app region; no iframe height mutation.
  function sendHeight() {}
  
