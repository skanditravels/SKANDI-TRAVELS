    let currentUserRole = null;
    let currentView = "home";
    let currentAppId = null;
    let currentNewsIndex = 0;
    let taskFilter = "open";
    let appGroupFilter = "All";
    let notificationsOpen = false;
    let profileOpen = false;
    let devToolsCollapsed = false;
    let mobileSearchOpen = false;
    let activeDialogId = null;
    let currentProfileTab = "spotlight";
    let directoryQuery = "";
    let currentHrView = "workforce";
    let currentHrEmployeeTab = "personal";
    let currentRecruitingView = "dashboard",readinessTimeout;
    let currentPerformanceView = "reports";
    let hrWorkforceScope = "active";
    let hrSearchQuery = "";
    let hrSelectedEmployeeId = "";
    let hrSelectedCandidateId = "";
    let hrSelectedJobId = "";
    let hrEmployeeDraftMode = false;
    let badgeSelectedId = "";
    let badgeManualOpen = false;
    let badgeShowBack = false;
    let badgeOverride = {};
    const recruitingOfferDrafts = new Map();
    let activeOfferComposer = null;
    let addressLookupTimer = null;
    let workspaceConnectionTimer = null;
    let addressLookupSequence = 0;
    let addressLookupInput = null;
    let addressLookupItems = [];
    let directoryAutoloadScheduled = false;
    let lastPortalMarkup = "";
    let currentActionElement = null;
    let lastActionOrigin = null;
    const actionOrigins = new Map();
    const hrEmployeeDrafts = new Map();
    let pendingEmployeeSave = null;
    let regionCountryOptions = null;
    let intranetMedia = { welcome:"", team:"" };
    let hrReadyScheduled = false;
    const $ = id => document.getElementById(id);

    const completedTasks = new Set();
    const dismissedTasks = new Set();
    const favoriteApps = new Set();
    const readNotifications = new Set();

    const portalMutationTypes = new Set(["INTRANET_TASK_COMPLETE", "INTRANET_TASK_DISMISS", "INTRANET_FAVORITES_UPDATE", "INTRANET_NOTIFICATIONS_READ"]);
    const pendingPortalMutations = new Map();
    const selectionKeys = ["completedTaskIds", "dismissedTaskIds", "favoriteApps", "readNotificationIds"];
    let confirmedPortalSelections = Object.fromEntries(selectionKeys.map(key => [key, []]));
    let portalMutationSequence = 0;

    function restorePortalSelections() {
      const sets = { completedTaskIds: completedTasks, dismissedTaskIds: dismissedTasks, favoriteApps, readNotificationIds: readNotifications };
      selectionKeys.forEach(key => {
        sets[key].clear();
        (confirmedPortalSelections[key] || []).forEach(id => sets[key].add(String(id)));
      });
      pendingPortalMutations.forEach(({ type, payload }) => {
        if (type === "INTRANET_TASK_COMPLETE") completedTasks.add(String(payload.id));
        if (type === "INTRANET_TASK_DISMISS") dismissedTasks.add(String(payload.id));
        if (type === "INTRANET_NOTIFICATIONS_READ") payload.ids.forEach(id => readNotifications.add(String(id)));
        if (type === "INTRANET_FAVORITES_UPDATE") {
          favoriteApps.clear();
          payload.ids.forEach(id => favoriteApps.add(String(id)));
        }
      });
    }

    function settlePortalMutation(requestId) {
      const pending = pendingPortalMutations.get(requestId);
      if (pending) window.clearTimeout(pending.timeout);
      pendingPortalMutations.delete(requestId);
      return pending;
    }

    function requestPortalMutation(type, payload) {
      if (!portalState.connected) return;
      const requestId = `sf-${Date.now()}-${++portalMutationSequence}`;
      const timeout = window.setTimeout(() => {
        if (!pendingPortalMutations.has(requestId)) return;
        settlePortalMutation(requestId);
        restorePortalSelections();
        renderPortal();
        showToast("Update not confirmed", "Refreshing your saved data. The connection did not confirm this update in time.", "warning");
        post("INTRANET_REFRESH");
      }, 30000);
      pendingPortalMutations.set(requestId, { type, payload, timeout });
      restorePortalSelections();
      post(type, { ...payload, requestId });
    }

    function confirmPortalSelections(payload) {
      const pending = settlePortalMutation(payload.requestId);
      selectionKeys.forEach(key => {
        if (Array.isArray(payload[key])) confirmedPortalSelections[key] = payload[key].map(String);
      });
      restorePortalSelections();
      renderPortal();
      if (pending?.type === "INTRANET_TASK_COMPLETE") showToast("Task completed", "The backend confirmed the update.");
      if (pending?.type === "INTRANET_TASK_DISMISS") showToast("Task dismissed", "Your saved dashboard was updated.", "info");
    }

    function canManageHrRecords() {
      return getProfile()?.successFactorsAccess?.manage === true && portalState.hr.authorized !== false;
    }

    function applyHrReadOnlyControls() {
      if (canManageHrRecords()) return;
      document.querySelectorAll('#hrEmployeeForm input, #hrEmployeeForm select, #hrEmployeeForm textarea, button[form="hrEmployeeForm"], [data-action="hr-new-employee"], [data-action="hr-generate-skid"], [data-action="hr-archive-employee"], [data-action="hr-confirm-archive"]').forEach(element => {
        element.disabled = true;
        element.setAttribute("aria-disabled", "true");
        element.title = "Your current permission allows viewing this information.";
      });
    }



    const roles = {
      Driver: {
        key: "Driver",
        label: "Blue-Collar / Driver",
        shortLabel: "Driver",
        greeting: "Your roster, tasks, and employee services in one place."
      },
      "HR Admin": {
        key: "HR Admin",
        label: "HR Admin",
        shortLabel: "HR Admin",
        greeting: "Manage people data, recruiting, credentials, and workforce documents."
      },
      Manager: {
        key: "Manager",
        label: "Operations Manager",
        shortLabel: "Manager",
        greeting: "Keep teams, fleet coverage, and approvals moving."
      }
    };


    /* =========================================================
       SKANDI canonical organization context
       Generated from SKANDI Organization & Role Codebook 2026-09-08.
       IMPORTANT: catalog mappings personalize presentation only. They never
       grant permissions; authorization must still come from the backend.
       ========================================================= */
    const SKANDI_COMPANY_CODE = "SK01";

    const HR_MODULES = Object.freeze([
      ["workforce", "Workforce", "directory"],
      ["employee", "Employee Central", "profile"],
      ["organization", "Organization", "apps"],
      ["recruiting", "Recruiting", "task"],
      ["performance", "Performance & Learning", "news"],
      ["badge", "Badge Control", "profile"],
      ["access", "Access & Portal", "lock"]
    ]);

    const HR_PERMISSIONS = Object.freeze([
      ["altea", "ALTEA", "Operations cockpit"],
      ["mail", "Mail", "Internal staff mail"],
      ["grouptalk", "GroupTalk", "Internal groups"],
      ["uniform", "Uniform", "Uniform orders"],
      ["myroster", "MyRoster", "Shifts and duties"],
      ["payroll", "Payroll", "Compensation and paystubs"],
      ["inventory-control", "Inventory", "Inventory control"],
      ["hr", "HR", "Staff management"],
      ["policies", "Policies", "Internal policies"],
      ["badge-generator", "Badge", "Print staff badges"],
      ["help-data", "Help Data", "Help Center records"]
    ]);

    const RECRUITING_STAGES = Object.freeze([
      ["applied", "Applied"],
      ["screening", "Screening"],
      ["interview", "Interview"],
      ["sra", "SRA"],
      ["dgr", "DGR"],
      ["offer", "Offer"],
      ["hired", "Hired"]
    ]);

    const EMPTY_COLLECTIONS = Object.freeze({
      newsItems: Object.freeze([]),
      toDoTasks: Object.freeze([]),
      applicationTiles: Object.freeze([]),
      quickActions: Object.freeze([]),
      notifications: Object.freeze([])
    });

    /* =========================================================
       Parent/backend bridge adapted from the supplied RIAINTRA
       implementation. The SAP Fiori presentation remains local;
       data, persistence, directory search, and navigation are
       delegated to the trusted parent application with postMessage.
       ========================================================= */
    const SOURCE = "SKANDI_HR_STAFF";
    const PARENT_SOURCE = "SKANDI_WIX_PARENT";
    const ALL_ROLES = Object.keys(roles);
    const EMBED_CONFIG = Object.freeze({
      devTools: Boolean(window.SKANDI_SUCCESSFACTORS_CONFIG?.devTools) || new URLSearchParams(window.location.search).get("devtools") === "1",
      parentOrigin: window.SKANDI_SUCCESSFACTORS_CONFIG?.parentOrigin || ""
    });
    let parentOrigin = "*"; // Wix Preview/Live parent origins can differ.
    let masterConfig = { routes: {}, internal: {}, brand: {} };
    let masterNavigation = { routes: {}, internal: {} };
    // Wix can deliver the shared portal and HR responses in either order because
    // the page bridge receives INTRANET_READY and HR_READY concurrently. Keep
    // module responses until the authenticated portal profile is available.
    const preconnectMessageTypes = new Set([
      "HR_SESSION",
      "HR_BOOTSTRAP",
      "HR_DATA",
      "INTRANET_HR_DATA",
      "HR_STAFF_LIST",
      "HR_ORG_CATALOG",
      "HR_REPORTS",
      "HR_ERROR",
      "CAREERS_BOOTSTRAP",
      "CAREERS_DATA",
      "CAREERS_REFRESH_RESULT",
      "CAREERS_ERROR"
    ]);
    const pendingPreconnectMessages = [];

    function queuePreconnectMessage(data, payload, origin) {
      // Keep the queue bounded while preserving the first-in/first-out contract.
      if (pendingPreconnectMessages.length >= 24) pendingPreconnectMessages.shift();
      pendingPreconnectMessages.push({
        type: String(data.type || ""),
        payload: payload || {},
        origin: origin || ""
      });
    }

    function replayPreconnectMessages() {
      if (!portalState.connected || !pendingPreconnectMessages.length) return;
      const queued = pendingPreconnectMessages.splice(0, pendingPreconnectMessages.length);
      queued.forEach((item) => {
        onParentMessage({
          source: window.parent,
          origin: item.origin,
          data: { source: PARENT_SOURCE, type: item.type, payload: item.payload }
        });
      });
    }

    function masterRoutes() {
      return { ...(masterConfig?.routes || {}), ...(masterNavigation?.routes || {}) };
    }

    function requestMasterNavigation(path) {
      const value = String(path || "").trim();
      if (!isSafeNavigationPath(value)) return;
      post("MASTER_NAVIGATE", { path: value });
    }

    const portalState = {
      status: "waiting",
      error: null,
      connected: false,
      importedRole: null,
      profile: null,
      apps: null,
      news: null,
      tasks: null,
      quickActions: null,
      notifications: null,
      usefulLinks: [],
      appWorkspaces: {},
      stats: {},
      colleagues: [],
      colleaguesLoaded: false,
      directoryError: "",
      selectedColleague: null,
      payroll: normalizePayroll({}),
      payrollTab: "paystubs",
      hr: normalizeHrData({}),
      lastOutbound: null,
      lastInboundAt: null
    };

    function normalizeOrigin(value) {
      if (!value) return "";
      try {
        const url = new URL(value, window.location.href);
        return /^https?:$/.test(url.protocol) ? url.origin : "";
      } catch {
        return "";
      }
    }

    function resolveInitialParentOrigin() {
      const configured = normalizeOrigin(EMBED_CONFIG.parentOrigin);
      if (configured) return configured;
      const referrerOrigin = normalizeOrigin(document.referrer);
      return referrerOrigin || "*";
    }

    function isSafeNavigationPath(value) {
      const path = String(value || "").trim();
      if (!path || /^(javascript|data|vbscript):/i.test(path)) return false;
      if (path.startsWith("/") && !path.startsWith("//")) return true;
      try {
        const url = new URL(path);
        return url.protocol === "https:";
      } catch {
        return false;
      }
    }

    function safeImageSource(value) {
      const source = String(value || "").trim();
      if (!source) return "";
      if (/^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(source)) return source;
      try {
        const url = new URL(source, window.location.href);
        return /^https?:$/.test(url.protocol) ? url.href : "";
      } catch {
        return "";
      }
    }

    function slugify(value, fallback) {
      const slug = String(value || "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      return slug || fallback;
    }

    function mapRoleName(value) {
      const normalized = String(value || "").trim().toLowerCase();
      const words = normalized.replace(/_/g, " ");
      if (!normalized) return null;
      if (words === "manager" || words.includes("operations manager") || words.includes("supervisor")) return "Manager";
      if (["hr admin", "hr manager", "payroll admin"].includes(words) || words.includes("human resources") || words.includes("hr administrator")) return "HR Admin";
      if (words === "driver" || words.includes("blue-collar") || words.includes("blue collar") || words.includes("coach driver")) return "Driver";
      return roles[value] ? value : null;
    }

    function inferRole(profile = {}) {
      if (profile.isHr || profile.isHR || profile.isAdmin || profile.isPayrollAdmin) return "HR Admin";
      if (profile.canManage || profile.isManager || profile.manager === true) return "Manager";
      const mapped = mapRoleName(profile.role || profile.systemRole || profile.position || profile.jobTitle);
      if (mapped) return mapped;
      return Object.keys(profile).length ? "Driver" : null;
    }

    function profileAccessTokens(profile = {}) {
      const sources = [
        profile.permissions,
        profile.permissionGroups,
        profile.allowedApps,
        profile.entitlements,
        profile.accessGroups,
        profile.roles,
        profile.role,
        profile.systemRole,
        profile.hrisSystemUserRole,
        profile.accessLevel
      ];
      const values = [];
      sources.forEach(source => {
        if (Array.isArray(source)) {
          source.forEach(value => values.push(value));
        } else if (source && typeof source === "object") {
          Object.entries(source).forEach(([key, enabled]) => {
            if (enabled === true || enabled === "true" || enabled === 1) values.push(key);
          });
        } else if (source !== undefined && source !== null) {
          values.push(...String(source).split(/[;,|]/));
        }
      });
      return values.map(value => String(value).trim().toLowerCase()).filter(Boolean);
    }

    function successFactorsAccess(profile = getProfile()) {
      const explicit = profile?.successFactorsAccess && typeof profile.successFactorsAccess === "object"
        ? profile.successFactorsAccess
        : {};
      const tokens = new Set(profileAccessTokens(profile).map(token => token.replace(/\s+/g, " ").trim()));
      const roleText = String(
        profile.role || profile.position || profile.jobTitle || profile.systemRole || profile.hrisSystemUserRole || ""
      ).trim().toLowerCase();

      const hasToken = (...values) => values.some(value => {
        const wanted = String(value || "").toLowerCase();
        return tokens.has(wanted) || tokens.has(wanted.replace(/ /g, "_")) || tokens.has(wanted.replace(/ /g, "-"));
      });

      const recruitingRole = /(recruit|talent acquisition|talent partner|candidate experience|staffing)/i.test(roleText);
      const badgeRole = /(badge|credential|identity admin)/i.test(roleText);
      const fullHrRole = /(human resources|people operations|people & culture|hr administrator|hr admin|hr director|head of hr|chief people|people director)/i.test(roleText);
      const executiveAdmin = /(super admin|administrator|founder|chief executive|\bceo\b|\bowner\b)/i.test(roleText);

      const explicitKeys = Object.keys(explicit);
      const explicitMode = explicitKeys.length > 0;
      const fullHr = explicitMode && Object.prototype.hasOwnProperty.call(explicit, "fullHr")
        ? explicit.fullHr === true
        : (fullHrRole || executiveAdmin || hasToken("hr", "hr_admin", "human resources", "people operations", "all"));

      const recruiting = Object.prototype.hasOwnProperty.call(explicit, "recruiting")
        ? explicit.recruiting === true
        : (fullHr || recruitingRole || hasToken("recruiting", "recruiter", "recruiting_admin", "talent acquisition", "careers_control", "careers-control", "all"));


      const badge = Object.prototype.hasOwnProperty.call(explicit, "badge")
        ? explicit.badge === true
        : (fullHr || badgeRole || hasToken("badge", "badge_generator", "badge-generator", "badge_control", "badge-control", "all"));

      const workforce = Object.prototype.hasOwnProperty.call(explicit, "workforce")
        ? explicit.workforce === true
        : fullHr;
      const employee = Object.prototype.hasOwnProperty.call(explicit, "employee")
        ? explicit.employee === true
        : fullHr;
      const organization = Object.prototype.hasOwnProperty.call(explicit, "organization")
        ? explicit.organization === true
        : fullHr;
      const performance = Object.prototype.hasOwnProperty.call(explicit, "performance")
        ? explicit.performance === true
        : fullHr;
      const access = Object.prototype.hasOwnProperty.call(explicit, "access")
        ? explicit.access === true
        : fullHr;

      return {
        fullHr,
        workforce,
        employee,
        organization,
        recruiting,
        performance,
        badge,
        access
      };
    }

    function canAccessHrModule(moduleId, profile = getProfile()) {
      const access = successFactorsAccess(profile);
      return access[moduleId] === true;
    }

    function allowedHrModules(profile = getProfile()) {
      return HR_MODULES.filter(([id]) => canAccessHrModule(id, profile));
    }

    function hasRecruitingAccess(profile = getProfile()) {
      return canAccessHrModule("recruiting", profile);
    }

    function hasHrAccess(profile = getProfile()) {
      if (!profile || typeof profile !== "object") return false;
      return allowedHrModules(profile).length > 0;
    }

    function normalizeAllowedRoles(item = {}, fallbackRole = currentUserRole) {
      const raw = item.allowedRoles || item.roles || item.allowedRole || item.roleKeys;
      const values = Array.isArray(raw) ? raw : raw ? [raw] : [];
      const mapped = values.map(mapRoleName).filter(Boolean);
      return mapped.length ? [...new Set(mapped)] : (fallbackRole ? [fallbackRole] : []);
    }

    function normalizeList(value) {
      if (Array.isArray(value)) return value.map(item => String(item ?? "").trim()).filter(Boolean);
      if (value === undefined || value === null || value === "") return [];
      if (typeof value === "object") return Object.entries(value).filter(([, enabled]) => enabled === true || enabled === "true" || enabled === 1).map(([key]) => key);
      return String(value).split(/[;,|]/).map(item => item.trim()).filter(Boolean);
    }

    function normalizeAudience(item = {}) {
      const scope = item.audience && typeof item.audience === "object" ? item.audience
        : item.scope && typeof item.scope === "object" ? item.scope
        : item.targeting && typeof item.targeting === "object" ? item.targeting
        : {};
      const pick = (...keys) => {
        for (const key of keys) {
          if (scope[key] !== undefined) return normalizeList(scope[key]);
          if (item[key] !== undefined) return normalizeList(item[key]);
        }
        return [];
      };
      return {
        allowedRoleIds: pick("allowedRoleIds", "roleIds", "jobRoleIds", "rolesCanonical"),
        allowedDepartmentIds: pick("allowedDepartmentIds", "departmentIds", "departments"),
        allowedDepartmentCodes: pick("allowedDepartmentCodes", "departmentCodes"),
        allowedBaseCodes: pick("allowedBaseCodes", "baseCodes", "bases", "markets"),
        allowedDestinationCodes: pick("allowedDestinationCodes", "destinationCodes", "destinations"),
        allowedAccessRoles: pick("allowedAccessRoles", "accessRoles", "alteaAccessRoles"),
        allowedCountries: pick("allowedCountries", "countryCodes", "countries"),
        permissionAny: pick("permissionAny", "permissionsAny", "anyPermissions"),
        permissionAll: pick("permissionAll", "permissionsAll", "allPermissions")
      };
    }

    function formatDateValue(value) {
      if (!value) return "";
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return String(value).slice(0, 24);
      return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    }

    function normalizeNewsItem(item = {}, index = 0, fallbackRole = currentUserRole) {
      const themes = ["", "theme-teal", "theme-indigo", "theme-amber", "theme-slate"];
      const title = String(item.title || item.headline || "").trim();
      if (!title) return null;
      return {
        ...item,
        id: String(item.id || item._id || slugify(title, "news-" + index)),
        title,
        eyebrow: item.eyebrow || item.label || "",
        summary: item.summary || item.description || item.excerpt || "",
        date: item.dateLabel || formatDateValue(item.publishDate || item.createdAt || item.date) || "",
        category: item.category || item.type || "",
        icon: item.icon || (item.auto ? "settings" : "megaphone"),
        theme: item.theme !== undefined ? item.theme : themes[index % themes.length],
        imageUrl: safeImageSource(item.imageUrl || item.heroImageUrl || item.image || item.media?.url || ""),
        cta: item.cta || item.actionLabel || "Read",
        details: item.details || item.body || item.content || item.summary || item.description || "",
        allowedRoles: normalizeAllowedRoles(item, fallbackRole),
        ...normalizeAudience(item)
      };
    }

    function normalizeTaskItem(item = {}, index = 0, fallbackRole = currentUserRole) {
      const title = String(item.title || item.label || "").trim();
      if (!title) return null;
      return {
        ...item,
        id: String(item.id || item._id || slugify(title, "task-" + index)),
        title,
        description: item.description || item.summary || item.body || "",
        due: item.due || item.dueLabel || formatDateValue(item.dueDate) || "",
        priority: ["high", "medium", "normal"].includes(String(item.priority).toLowerCase()) ? String(item.priority).toLowerCase() : "normal",
        category: item.category || item.workflow || "",
        action: item.action || item.actionLabel || "Open",
        owner: item.owner || item.requestedBy || "",
        reference: item.reference || item.referenceId || item.id || "",
        icon: item.icon || "task",
        allowedRoles: normalizeAllowedRoles(item, fallbackRole),
        ...normalizeAudience(item)
      };
    }

    // Older Wix sessions still use the original name. Only relabel a granted app.
    function creatorLabel(item) {
      return item.id === "policies" && item.title === "Policy Control"
        ? {...item,title:"Document Creator",subtitle:"Policy Control, manuals, forms and templates"} : item;
    }
    function normalizeAppItem(item = {}, index = 0, fallbackRole = currentUserRole) {
      item=creatorLabel(item);
      const palette = [
        ["#0057d2", "#eaf3fc"],
        ["#046c7a", "#e2f4f6"],
        ["#5c4cc4", "#f0edff"],
        ["#a93e00", "#fff3e8"]
      ][index % 4];
      const title = String(item.title || item.name || item.label || "").trim();
      if (!title) return null;
      return {
        ...item,
        id: String(item.id || item._id || slugify(title, "app-" + index)),
        title,
        subtitle: item.subtitle || item.description || item.summary || "",
        icon: item.icon || "apps",
        color: item.color || palette[0],
        soft: item.soft || item.backgroundColor || palette[1],
        group: item.group || item.category || item.permissionGroup || "",
        metric: item.metric !== undefined ? String(item.metric) : (item.badge !== undefined ? String(item.badge) : ""),
        metricLabel: item.metricLabel || "",
        tag: item.tag || item.system || "",
        path: item.path || item.href || item.route || item.url || "",
        wide: Boolean(item.wide),
        allowedRoles: normalizeAllowedRoles(item, fallbackRole),
        ...normalizeAudience(item)
      };
    }

    function normalizeQuickAction(item = {}, index = 0, fallbackRole = currentUserRole) {
      if ((item.target || item.appId || item.id) === "policies" && item.title === "Policy Control") {
        item={...item,title:"Document Creator",subtitle:"Policy Control, manuals, forms and templates"};
      }
      const title = String(item.title || item.label || "").trim();
      const target = String(item.target || item.appId || item.id || "").trim();
      const path = String(item.path || item.href || item.route || "").trim();
      if (!title || (!target && !isSafeNavigationPath(path)) || (path && !isSafeNavigationPath(path))) return null;
      return {
        ...item,
        id: String(item.id || item._id || "quick-" + index),
        title,
        subtitle: item.subtitle || item.description || "",
        icon: item.icon || "apps",
        target,
        path,
        allowedRoles: normalizeAllowedRoles(item, fallbackRole),
        ...normalizeAudience(item)
      };
    }

    function normalizeNotification(item = {}, index = 0, fallbackRole = currentUserRole) {
      const title = String(item.title || item.label || "").trim();
      if (!title) return null;
      return {
        ...item,
        id: String(item.id || item._id || "notification-" + index),
        title,
        body: item.body || item.summary || item.description || "",
        time: item.time || item.timeLabel || formatDateValue(item.createdAt) || "",
        icon: item.icon || "bell",
        allowedRoles: normalizeAllowedRoles(item, fallbackRole),
        ...normalizeAudience(item)
      };
    }

    function sanitizeColleague(item = {}) {
      const displayName = String(item.displayName || item.fullName || item.name || [item.firstName, item.lastName].filter(Boolean).join(" ")).trim();
      if (!displayName) return null;
      return {
        displayName,
        firstName: item.firstName || "",
        lastName: item.lastName || "",
        jobTitle: item.jobTitle || item.position || item.role || "",
        roleId: item.roleId || item.jobRoleId || item.hrRoleId || "",
        departmentId: item.departmentId || item.assignedDepartmentId || item.hrDepartmentId || "",
        department: item.department || item.assignedDepartment || "",
        baseCode: item.baseCode || item.baseId || item.assignedBaseId || item.baseMarketCode || "",
        station: item.station || item.base || item.assignedBase || item.baseAirportIata || "",
        corporateEmailAddress: item.corporateEmailAddress || item.workEmail || item.companyEmail || item.email || "",
        workPhone: item.workPhone || item.phoneWork || item.officePhone || "",
        skId: item.skId || item.skID || item.employeeId || ""
      };
    }

    function normalizeUsefulLink(item = {}, index = 0, fallbackRole = currentUserRole) {
      const source = Array.isArray(item)
        ? { title: item[0], subtitle: item[1], path: item[2], icon: item[3] }
        : item;
      const title = String(source.title || source.label || "").trim();
      const path = String(source.path || source.href || source.route || "").trim();
      if (!title || !isSafeNavigationPath(path)) return null;
      return {
        id: String(source.id || source._id || "service-" + index),
        title,
        subtitle: source.subtitle || source.description || "",
        path,
        icon: source.icon || "apps",
        allowedRoles: normalizeAllowedRoles(source, fallbackRole),
        ...normalizeAudience(source)
      };
    }

    function normalizeWorkspace(item = {}) {
      return {
        heading: String(item.heading || item.title || "Application Data"),
        metrics: Array.isArray(item.metrics)
          ? item.metrics.filter(Array.isArray).map(metric => metric.slice(0, 3).map(displayPortalValue))
          : [],
        columns: Array.isArray(item.columns) ? item.columns.map(displayPortalValue) : [],
        rows: Array.isArray(item.rows)
          ? item.rows.filter(Array.isArray).map(row => row.map(displayPortalValue))
          : []
      };
    }

    function normalizePayroll(payload = {}) {
      const root = payload.payroll || payload || {};
      return {
        paystubs: Array.isArray(root.paystubs) ? root.paystubs : [],
        taxDocuments: Array.isArray(root.taxDocuments) ? root.taxDocuments : (Array.isArray(root.taxDocs) ? root.taxDocs : []),
        payrollProfile: root.payrollProfile || payload.payrollProfile || {},
        paymentPreference: root.paymentPreference || payload.paymentPreference || {},
        helpRequests: Array.isArray(root.helpRequests) ? root.helpRequests : [],
        profile: root.profile || payload.profile || {}
      };
    }

    function objectValue(value) {
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    }

    function arrayValue(...values) {
      const value = values.find(Array.isArray);
      return value ? value.filter(item => item !== undefined && item !== null) : [];
    }

    function normalizeRecruiting(payload = {}) {
      const root = objectValue(payload);
      return {
        profile: objectValue(root.profile),
        settings: objectValue(root.settings),
        candidates: arrayValue(root.candidates, root.applicants, root.items).map(c=>({...c,
          positionApplied:c.positionApplied||c.payload?.positionTitle||c.payload?.positionApplied||c.position_id,
          location:c.location||c.payload?.preferredBase||c.payload?.location})),
        historySegments: arrayValue(root.historySegments, root.employmentHistory),
        historyGaps: arrayValue(root.historyGaps, root.gaps),
        documents: arrayValue(root.documents),
        jobPostings: arrayValue(root.jobPostings, root.jobs),
        interviews: arrayValue(root.interviews, root.tests),
        vettingCases: arrayValue(root.vettingCases, root.securityChecks),
        trainingRecords: arrayValue(root.trainingRecords, root.training),
        onboardingTasks: arrayValue(root.onboardingTasks, root.onboarding),
        auditEvents: arrayValue(root.auditEvents, root.audit),
        integrationSnapshots: arrayValue(root.integrationSnapshots, root.integrations),
        documentRequirements: arrayValue(root.documentRequirements),
        documentTemplates: arrayValue(root.documentTemplates),
        documentPackets: arrayValue(root.documentPackets),
        documentPacketItems: arrayValue(root.documentPacketItems),
        outboundMessages: arrayValue(root.outboundMessages, root.outbox),
        emailIdentities: arrayValue(root.emailIdentities),
        mailboxThreads: arrayValue(root.mailboxThreads, root.careerMailboxThreads),
        mailboxMessages: arrayValue(root.mailboxMessages, root.careerMailboxMessages),
        viewState: objectValue(root.viewState)
      };
    }


    function normalizeHrData(payload = {}) {
      const container = objectValue(payload.hr) && Object.keys(objectValue(payload.hr)).length
        ? objectValue(payload.hr)
        : objectValue(payload.hrData) && Object.keys(objectValue(payload.hrData)).length
          ? objectValue(payload.hrData)
          : objectValue(payload.humanResources) && Object.keys(objectValue(payload.humanResources)).length
            ? objectValue(payload.humanResources)
            : objectValue(payload);
      const recruitingSource = objectValue(container.recruiting);
      const careersSource = Object.keys(recruitingSource).length ? recruitingSource : objectValue(container.careers);
      const reports = objectValue(container.reports);
      const access = objectValue(container.access);
      const hrItems = Array.isArray(container.items) && container.items.some(item =>
        item && typeof item === "object" && (item.skId || item.employeeId || item.employeeNumber || item.employmentStatus || item.jobTitle)
      ) ? container.items : [];
      const recruitingPayload = Object.keys(careersSource).length
        ? careersSource
        : hasOwnAny(container, ["candidates", "applicants", "jobPostings", "jobs", "historySegments", "vettingCases", "onboardingTasks"])
          ? container
          : {};
      return {
        authorized: container.authorized !== false,
        staff: arrayValue(container.staff, container.employees, hrItems, payload.hrStaff),
        archive: arrayValue(container.archive, container.archivedStaff, container.archivedEmployees),
        organization: (() => {
          const direct = arrayValue(container.organization, container.orgChart, container.reportingLines);
          if (direct.length) return direct;
          const summary = objectValue(container.organization);
          const departments = arrayValue(summary.departments).map(item => ({
            type: "Department",
            name: item.name || item.department || "",
            employees: item.count ?? item.employees ?? 0,
            active: item.active ?? 0,
            inactive: item.inactive ?? 0
          }));
          const stations = arrayValue(summary.stations).map(item => ({
            type: "Station",
            name: item.name || item.station || "",
            employees: item.count ?? item.employees ?? 0
          }));
          return [...departments, ...stations];
        })(),
        reports: {
          ...reports,
          goals: arrayValue(reports.goals, container.goals),
          qualifications: arrayValue(reports.qualifications, container.qualifications),
          expiries: arrayValue(reports.expiries, reports.expiring, container.expiries),
          training: arrayValue(reports.training, container.trainingReports),
          compliance: arrayValue(reports.compliance, container.complianceReports)
        },
        notes: arrayValue(container.notes, container.auditNotes, container.learningNotes),
        recruiting: normalizeRecruiting(recruitingPayload),
        access: {
          ...access,
          roles: arrayValue(access.roles, container.roles),
          permissionCatalog: arrayValue(access.permissionCatalog),
          portalResults: arrayValue(access.portalResults, container.portalResults)
        },
        selectedId: String(container.selectedId || container.selectedEmployeeId || ""),
        lastUpdatedAt: container.lastUpdatedAt || container.updatedAt || ""
      };
    }

    function mergeArrayField(current, incoming) {
      return Array.isArray(incoming) ? incoming : (Array.isArray(current) ? current : []);
    }

    function hasOwnAny(object, keys) {
      return keys.some(key => Object.prototype.hasOwnProperty.call(object, key));
    }

    function mergeNormalizedSection(current, next, raw, aliases, objectKeys = [], stringKeys = []) {
      const merged = { ...current };
      Object.entries(aliases).forEach(([normalizedKey, sourceKeys]) => {
        if (hasOwnAny(raw, sourceKeys)) merged[normalizedKey] = next[normalizedKey];
      });
      objectKeys.forEach(key => {
        if (Object.prototype.hasOwnProperty.call(raw, key)) merged[key] = next[key];
      });
      stringKeys.forEach(key => {
        if (Object.prototype.hasOwnProperty.call(raw, key)) merged[key] = next[key];
      });
      return merged;
    }

    function mergeHrData(current = normalizeHrData({}), incoming = {}) {
      const next = normalizeHrData(incoming);
      const source = objectValue(incoming.hr) && Object.keys(objectValue(incoming.hr)).length
        ? objectValue(incoming.hr)
        : objectValue(incoming.hrData) && Object.keys(objectValue(incoming.hrData)).length
          ? objectValue(incoming.hrData)
          : objectValue(incoming);
      const recruitingSource = objectValue(source.recruiting);
      const careersSource = Object.keys(recruitingSource).length ? recruitingSource : objectValue(source.careers);
      const mergedRecruiting = Object.keys(careersSource).length ? mergeNormalizedSection(
        current.recruiting,
        next.recruiting,
        careersSource,
        {
          candidates: ["candidates", "applicants", "items"],
          historySegments: ["historySegments", "employmentHistory"],
          historyGaps: ["historyGaps", "gaps"],
          documents: ["documents"],
          jobPostings: ["jobPostings", "jobs"],
          interviews: ["interviews", "tests"],
          vettingCases: ["vettingCases", "securityChecks"],
          trainingRecords: ["trainingRecords", "training"],
          onboardingTasks: ["onboardingTasks", "onboarding"],
          auditEvents: ["auditEvents", "audit"],
          integrationSnapshots: ["integrationSnapshots", "integrations"],
          documentRequirements: ["documentRequirements"],
          documentTemplates: ["documentTemplates"],
          documentPackets: ["documentPackets"],
          documentPacketItems: ["documentPacketItems"],
          outboundMessages: ["outboundMessages", "outbox"],
          emailIdentities: ["emailIdentities"],
          mailboxThreads: ["mailboxThreads", "careerMailboxThreads"],
          mailboxMessages: ["mailboxMessages", "careerMailboxMessages"]
        },
        ["profile", "settings", "viewState"]
      ) : current.recruiting;
      return {
        ...current,
        ...next,
        authorized: Object.prototype.hasOwnProperty.call(source, "authorized") ? next.authorized : current.authorized,
        staff: mergeArrayField(current.staff, Array.isArray(source.staff) ? source.staff : (Array.isArray(source.employees) ? source.employees : (Array.isArray(source.items) ? source.items : undefined))),
        archive: mergeArrayField(current.archive, Array.isArray(source.archive) ? source.archive : (Array.isArray(source.archivedStaff) ? source.archivedStaff : undefined)),
        organization: mergeArrayField(current.organization, Array.isArray(source.organization) ? source.organization : (Array.isArray(source.orgChart) ? source.orgChart : undefined)),
        notes: mergeArrayField(current.notes, Array.isArray(source.notes) ? source.notes : (Array.isArray(source.auditNotes) ? source.auditNotes : undefined)),
        reports: Object.keys(objectValue(source.reports)).length ? next.reports : current.reports,
        recruiting: mergedRecruiting,
        access: Object.keys(objectValue(source.access)).length ? { ...current.access, ...next.access } : current.access,
        selectedId: hasOwnAny(source, ["selectedId", "selectedEmployeeId"]) ? next.selectedId : current.selectedId,
        lastUpdatedAt: hasOwnAny(source, ["lastUpdatedAt", "updatedAt"]) ? next.lastUpdatedAt : current.lastUpdatedAt
      };
    }

    function getProfile() {
      return portalState.profile || {};
    }

    function collectionItems(collection) {
      const stateKeys = {
        newsItems: "news",
        toDoTasks: "tasks",
        applicationTiles: "apps",
        quickActions: "quickActions",
        notifications: "notifications"
      };
      const stateKey = stateKeys[collection];
      const imported = stateKey ? portalState[stateKey] : null;
      return Array.isArray(imported) ? imported : (EMPTY_COLLECTIONS[collection] || []);
    }

    function clearPortalData(status = "waiting", error = null) {
      EC.reset();
      currentProfileTab="spotlight";
      closeDialog();
      recruitingOfferDrafts.clear();
      hrEmployeeDrafts.clear();
      actionOrigins.clear();
      pendingEmployeeSave = null;
      directoryAutoloadScheduled = false;
      lastPortalMarkup = "";
      activeOfferComposer = null;
      currentUserRole = null;
      currentView = "home";
      currentAppId = null;
      currentNewsIndex = 0;
      directoryQuery = "";
      currentHrView = "workforce";
      currentHrEmployeeTab = "personal";
      currentRecruitingView = "dashboard";
      currentPerformanceView = "reports";
      hrWorkforceScope = "active";
      hrSearchQuery = "";
      hrSelectedEmployeeId = "";
      hrSelectedCandidateId = "";
      hrSelectedJobId = "";
      hrEmployeeDraftMode = false;
      badgeSelectedId = "";
      badgeManualOpen = false;
      badgeShowBack = false;
      badgeOverride = {};
      portalState.status = status;
      portalState.error = error;
      portalState.connected = false;
      pendingPreconnectMessages.splice(0, pendingPreconnectMessages.length);
      pendingPortalMutations.forEach(item => window.clearTimeout(item.timeout));
      pendingPortalMutations.clear();
      confirmedPortalSelections = Object.fromEntries(selectionKeys.map(key => [key, []]));
      portalState.importedRole = null;
      portalState.profile = null;
      portalState.apps = [];
      portalState.news = [];
      portalState.tasks = [];
      portalState.quickActions = [];
      portalState.notifications = [];
      portalState.usefulLinks = [];
      portalState.appWorkspaces = {};
      portalState.stats = {};
      portalState.colleagues = [];
      portalState.colleaguesLoaded = false;
      portalState.directoryError = "";
      portalState.selectedColleague = null;
      portalState.payroll = normalizePayroll({});
      portalState.hr = normalizeHrData({});
      portalState.lastOutbound = null;
      completedTasks.clear();
      dismissedTasks.clear();
      favoriteApps.clear();
      readNotifications.clear();
      closeShellPopovers();
      if (document.getElementById("modalRoot")) closeDialog();
    }

    function importBootstrap(payload = {}, origin = "") {
      const profile = payload.profile && typeof payload.profile === "object" ? payload.profile : null;
      const importedRole = mapRoleName(payload.currentUserRole || payload.role) || inferRole(profile || {});
      const previousId = String(portalState.profile?.agentUserId || portalState.profile?.id || "");
      const incomingId = String(profile?.agentUserId || profile?.id || "");
      const continuing = portalState.connected && previousId && previousId === incomingId;
      portalState.lastInboundAt = new Date().toISOString();

      if (!profile || !importedRole) {
        clearPortalData("error", "The bootstrap response did not include an authenticated employee profile and supported role.");
        return portalState;
      }

      if (portalState.connected && !continuing) clearPortalData();

      currentUserRole = importedRole;
      portalState.status = "ready";
      portalState.error = null;
      portalState.connected = true;
      portalState.importedRole = importedRole;
      portalState.profile = profile;
      const rawApps = Array.isArray(payload.apps) ? payload.apps : Array.isArray(payload.applications) ? payload.applications : [];
      portalState.apps = rawApps.map((item, index) => normalizeAppItem(item, index, importedRole)).filter(Boolean);
      const rawNews = [
        ...(Array.isArray(payload.news) ? payload.news : []),
        ...(Array.isArray(payload.companyNews) ? payload.companyNews : []),
        ...(Array.isArray(payload.announcements) ? payload.announcements : []),
        ...(Array.isArray(payload.departmentNews) ? payload.departmentNews : []),
        ...(Array.isArray(payload.baseNews) ? payload.baseNews : [])
      ];
      portalState.news = [...new Map(
        rawNews
          .map((item, index) => normalizeNewsItem(item, index, importedRole))
          .filter(Boolean)
          .map(item => [item.id, item])
      ).values()];
      const rawTasks = Array.isArray(payload.toDoTasks)
        ? payload.toDoTasks
        : Array.isArray(payload.tasks)
          ? payload.tasks
          : Array.isArray(payload.approvals)
            ? payload.approvals
            : null;
      portalState.tasks = rawTasks
        ? rawTasks.map((item, index) => normalizeTaskItem(item, index, importedRole)).filter(Boolean)
        : [];
      portalState.quickActions = Array.isArray(payload.quickActions)
        ? payload.quickActions.map((item, index) => normalizeQuickAction(item, index, importedRole)).filter(Boolean)
        : [];
      portalState.notifications = Array.isArray(payload.notifications)
        ? payload.notifications.map((item, index) => normalizeNotification(item, index, importedRole)).filter(Boolean)
        : [];
      const rawLinks = Array.isArray(payload.usefulLinks)
        ? payload.usefulLinks
        : Array.isArray(payload.links)
          ? payload.links
          : [];
      portalState.usefulLinks = rawLinks.map((item, index) => normalizeUsefulLink(item, index, importedRole)).filter(Boolean);
      const rawWorkspaces = payload.appWorkspaces && typeof payload.appWorkspaces === "object"
        ? payload.appWorkspaces
        : payload.applicationData && typeof payload.applicationData === "object"
          ? payload.applicationData
          : {};
      portalState.appWorkspaces = Object.fromEntries(
        Object.entries(rawWorkspaces).map(([id, workspace]) => [String(id), normalizeWorkspace(workspace)])
      );
      portalState.stats = payload.stats || {};
      portalState.payroll = normalizePayroll(payload);
      portalState.hr = hasHrAccess(profile) ? (continuing ? portalState.hr : normalizeHrData(payload)) : normalizeHrData({});
      if (!hasHrAccess(profile) && currentView === "hr") {
        currentView = "home";
        currentAppId = null;
        history.replaceState(null, "", routeHash("home"));
      }
      if (Array.isArray(payload.colleagues)) {
        portalState.colleagues = payload.colleagues.map(sanitizeColleague).filter(Boolean);
        portalState.colleaguesLoaded = true;
      } else if (!continuing) {
        portalState.colleagues = [];
        portalState.colleaguesLoaded = false;
      }
      if (origin && origin !== "null") parentOrigin = origin;
      completedTasks.clear();
      dismissedTasks.clear();
      readNotifications.clear();
      if (Array.isArray(payload.completedTaskIds)) {
        payload.completedTaskIds.forEach(id => completedTasks.add(String(id)));
      }
      if (Array.isArray(payload.dismissedTaskIds)) {
        payload.dismissedTaskIds.forEach(id => dismissedTasks.add(String(id)));
      }
      if (Array.isArray(payload.readNotificationIds)) {
        payload.readNotificationIds.forEach(id => readNotifications.add(String(id)));
      }
      favoriteApps.clear();
      if (Array.isArray(payload.favoriteApps)) {
        payload.favoriteApps.forEach(id => favoriteApps.add(String(id)));
      }
      selectionKeys.forEach(key => {
        confirmedPortalSelections[key] = Array.isArray(payload[key]) ? payload[key].map(String) : [];
      });
      restorePortalSelections();
      if (!continuing) {
      currentNewsIndex = 0;
      taskFilter = "open";
      appGroupFilter = "All";
      currentHrView = "workforce";
      currentHrEmployeeTab = "personal";
      currentRecruitingView = "dashboard";
      currentPerformanceView = "reports";
      hrWorkforceScope = "active";
      hrSearchQuery = "";
      hrEmployeeDraftMode = false;
      const importedEmployeeId = portalState.hr.selectedId;
      hrSelectedEmployeeId = importedEmployeeId || "";
      badgeSelectedId = "";
      badgeOverride = {};
      badgeShowBack = false;
      }
      return portalState;
    }

    function post(type, payload = {}) {
      if (["HR_STAFF_SAVE", "HR_GENERATE_SKID", "HR_STAFF_ARCHIVE", "HR_PRINT_BADGE", "HR_ORG_ASSIGN", "HR_WIX_MEMBER_PROVISION", "HR_BADGE_CONTROL_SAVE"].includes(type) && !canManageHrRecords()) {
        showToast("Read-only access", "Your current permission does not allow this change.", "warning");
        return null;
      }
      const message = {
        source: SOURCE,
        type,
        payload,
        timestamp: new Date().toISOString()
      };
      if (currentActionElement && type !== "HR_ADDRESS_SUGGEST") {
        const node=currentActionElement, form=node.form || node.closest?.("form");
        const origin={ node, formId:form?.id || node.getAttribute?.("form") || "", action:node.dataset?.action || "", id:node.dataset?.id || "", modal:Boolean(node.closest?.("#modalRoot")) };
        actionOrigins.set(type, origin); lastActionOrigin=origin;
        node.parentElement?.querySelector(":scope > .sf-inline-error")?.remove();
      }
      const diagnostic = type === "EC_REQUEST"
        ? { ...message, payload:{ op:payload.op, requestId:payload.requestId } }
        : type === "HR_ADDRESS_SUGGEST"
        ? { ...message, payload:{ requestId:payload.requestId, query:"[redacted]" } }
        : ["HR_STAFF_SAVE", "INTRANET_PROFILE_SAVE", "CAREERS_SAVE_CANDIDATE"].includes(type)
        ? { ...message, payload:{ ...payload, ...(payload.item ? {item:"[redacted]"} : {}), ...(payload.profile ? {profile:"[redacted]"} : {}) } }
        : type === "CAREERS_MOVE_CANDIDATE_STAGE" && payload.offerDetails
        ? { ...message, payload:{ candidateId:payload.candidateId, targetStage:payload.targetStage, offerDetails:"[redacted]" } }
        : type.startsWith("CAREERS_")?{...message,payload:"[redacted]"}:message;
      portalState.lastOutbound = diagnostic;
      window.parent.postMessage(message, "*");
      window.dispatchEvent(new CustomEvent("skandi:outbound", { detail: diagnostic }));
      return message;
    }

    function postPayroll(type, payload = {}) {
      return post(type, payload);
    }

    function onParentMessage(event) {
      const data = event.data || {};
      if (window.parent !== window && event.source !== window.parent) return;
      if (data.source !== PARENT_SOURCE) return;
      const incomingOrigin = normalizeOrigin(event.origin);
      const configuredOrigin = normalizeOrigin(EMBED_CONFIG.parentOrigin);

      // Wix Preview and Live can host the parent on different origins.
      // If an explicit origin is configured, enforce it. Otherwise event.source
      // must be window.parent and data.source must be SKANDI_WIX_PARENT.
      if (configuredOrigin && incomingOrigin !== configuredOrigin) return;
      if (incomingOrigin) parentOrigin = incomingOrigin;

      const payload = data.payload || {};
      if(data.type==="EC_RESULT"){EC.receive(payload);return;}

      if (data.type === "SKANDI_MASTER_CONFIG") {
        masterConfig = payload && typeof payload === "object" ? payload : { routes: {}, internal: {}, brand: {} };
        renderPortal({ background:true });
        return;
      }

      if (data.type === "SKANDI_MASTER_NAVIGATION") {
        masterNavigation = payload && typeof payload === "object" ? payload : { routes: {}, internal: {} };
        return;
      }

      if (data.type === "SKANDI_PRESENTATION_DATA") {
        const slots=Array.isArray(payload.mediaSlots)?payload.mediaSlots:[];
        const find=id=>safeImageSource(slots.find(slot=>slot.slotId===id)?.assetUrl || "");
        intranetMedia={welcome:find("riaintra-welcome"),team:find("riaintra-team")};
        renderPortal({background:true});
        return;
      }

      if (data.type === "RIAINTRA_HEADER_STATE") {
        return;
      }

      if (data.type === "SUCCESSFACTORS_HOST_READY") {
        post("SKANDI_MASTER_CONFIG_REQUEST", { requestedAt: new Date().toISOString(), component: "SUCCESSFACTORS" });
        post("MASTER_NAVIGATION_REQUEST", { requestedAt: new Date().toISOString(), component: "SUCCESSFACTORS" });
        post("INTRANET_READY", { requestedAt: new Date().toISOString(), reason: "HOST_READY" });
        scheduleHrReady();
        return;
      }

      if (data.type === "INTRANET_BOOTSTRAP") {
        if (payload.partial === true) {
          if (portalState.connected) confirmPortalSelections(payload);
          return;
        }
        const previousId=String(portalState.profile?.agentUserId || portalState.profile?.id || "");
        const incomingId=String(payload.profile?.agentUserId || payload.profile?.id || "");
        const continuing=portalState.connected && previousId && previousId===incomingId;
        importBootstrap(payload, incomingOrigin);
        if (!continuing && portalState.connected) { restoreWorkspaceView(); parseRoute(); }
        renderPortal({ background:true });
        if (portalState.connected) {
          // HR_READY and INTRANET_READY share one backend request. The HR
          // responses may have arrived first; apply them now that profile and
          // permissions are known instead of silently dropping them.
          replayPreconnectMessages();
          EC.request("WORKSPACE");
          EC.entered(currentView);
          if (!directoryAutoloadScheduled) {
            directoryAutoloadScheduled = true;
            window.setTimeout(() => { if (portalState.connected) post("INTRANET_COLLEAGUES_REQUEST", { background:true }); }, 1200);
            window.setTimeout(() => { if (portalState.connected && hasRecruitingAccess()) post("CAREERS_READY", { embeddedIn:"SKANDI_SUCCESSFACTORS", requestedAt:new Date().toISOString() }); }, 2400);
          }
        }
        return;
      }

      if (data.type === "INTRANET_SESSION_EXPIRED" || data.type === "INTRANET_SIGNED_OUT") {
        clearPortalData("error", payload.message || "The authenticated employee session has ended.");
        history.replaceState(null, "", routeHash("home"));
        renderPortal();
        const routes = masterRoutes();
        requestMasterNavigation(
          payload.redirectPath && isSafeNavigationPath(payload.redirectPath)
            ? payload.redirectPath
            : (routes.staffLogin || routes.riaintra || "/riaintra")
        );
        return;
      }

      // A portal/bootstrap failure is fatal. Module-level failures are not:
      // a recruiter error must never take the rest of SuccessFactors offline.
      if (data.type === "INTRANET_ERROR") {
        if (portalState.connected && payload.action === "INTRANET_COLLEAGUES_REQUEST" && payload.background === true) {
          portalState.directoryError = payload.message || "The directory could not be loaded.";
          renderPortal({background:true});
          return;
        }
        if (portalState.connected && payload.action && !["INTRANET_READY", "INTRANET_REFRESH"].includes(payload.action)) {
          if (portalMutationTypes.has(payload.action)) {
            settlePortalMutation(payload.requestId);
            restorePortalSelections();
          }
          renderPortal({ background:true });
          showActionError(payload.action, payload.message || "The update could not be confirmed.");
          return;
        }
        clearPortalData(
          "error",
          payload.message || "SuccessFactors could not load the employee profile."
        );
        renderPortal();
        return;
      }

      if (!portalState.connected) {
        if (preconnectMessageTypes.has(data.type)) {
          queuePreconnectMessage(data, payload, incomingOrigin);
        }
        return;
      }

      if (data.type === "CAREERS_ERROR") {
        if(payload.action==="CAREERS_TEST_INTEGRATIONS")finishReadinessCheck();
        if (hasRecruitingAccess()) {
          showActionError(payload.action, payload.message || "The recruiting action could not be completed.");
        }
        return;
      }

      if (data.type === "HR_ADDRESS_SUGGESTIONS") {
        if (String(payload.requestId || "") !== String(addressLookupSequence) || !addressLookupInput?.isConnected) return;
        addressLookupItems = Array.isArray(payload.items) ? payload.items : [];
        const results = addressLookupInput.closest("label")?.querySelector(".sf-address-results");
        if (results) results.innerHTML = addressLookupItems.map((item,index)=>`<button class="sf-address-option" type="button" role="option" data-action="select-address" data-index="${index}">${escapeHtml(item.label || "")}</button>`).join("");
        return;
      }

      if (data.type === "HR_ERROR") {
        if (payload.action === "HR_ADDRESS_SUGGEST") {
          if (String(payload.requestId || "") === String(addressLookupSequence) && addressLookupInput?.isConnected) {
            const results = addressLookupInput.closest("label")?.querySelector(".sf-address-results");
            if (results) results.innerHTML = `<span class="sf-inline-error" role="alert">${escapeHtml(payload.message || "Address search is unavailable. Enter the address manually.")}</span>`;
          }
          return;
        }
        if (hasHrAccess()) showActionError(payload.action, payload.message || "The HR action could not be completed.");
        return;
      }

      if (data.type === "HR_SESSION") {
        if (!hasHrAccess()) return;
        portalState.hr = { ...portalState.hr, authorized: payload.authorized !== false };
        if (payload.authorized === false) {
          portalState.hr = normalizeHrData({ authorized: false });
          if (currentView === "hr") {
            history.replaceState(null, "", routeHash("home"));
            currentView = "home";
          }
          showToast("HR access unavailable", payload.message || "Your current permission set does not authorize HR Administration.", "warning");
        }
        renderPortal({ background:payload.authorized !== false });
        return;
      }

      if (["HR_BOOTSTRAP", "HR_DATA", "INTRANET_HR_DATA", "HR_STAFF_LIST"].includes(data.type)) {
        if (!hasHrAccess()) return;
        portalState.hr = mergeHrData(portalState.hr, payload);
        if (!hrSelectedEmployeeId && portalState.hr.selectedId) hrSelectedEmployeeId = portalState.hr.selectedId;
        renderPortal({ background:true });
        return;
      }

      if (data.type === "HR_ORG_CATALOG") {
        if (!hasHrAccess()) return;
        portalState.hr = { ...portalState.hr, orgCatalog: payload || {} };
        renderPortal({ background:true });
        return;
      }

      if (data.type === "HR_REPORTS") {
        if (!hasHrAccess()) return;
        portalState.hr = {
          ...portalState.hr,
          reports: normalizeHrData({ reports: payload }).reports
        };
        renderPortal({ background:true });
        return;
      }

      if(data.type==="CAREERS_AGREEMENT"){
        const f=$("careerApprovedOfferForm");
        if(f&&canManageHrRecords()&&payload.agreement){
          f.elements.approvedOfferText.value=payload.agreement.body;
          f.elements.reference.value=payload.agreement.reference;
        }
        return;
      }
      if(data.type==="CAREERS_PACKET_REVIEW"){
        const box=$("packetReviewDetails");
        if(!hasRecruitingAccess() || !box || box.dataset.packet!==payload.packetId ||
            recruitingCandidateId(selectedRecruitingCandidate()||{})!==payload.candidateId || box.dataset.revision!==payload.updatedAt)return;
        box.innerHTML='<p>Packet status · '+escapeHtml(payload.status)+'</p>'+
          (payload.incomplete?'<p>Some assigned documents are unavailable. Check this packet with HR.</p>':'')+
          renderRecordTable(payload.items,[
            ["Document",["title"]],["Document status",["status"],"status"],
            ["Applicant decision",row=>row.decision ? row.decision.replace(/_/g," ") : "No signed decision"],
            ["Recorded",row=>row.at?row.at.slice(0,10):"—"]
          ],{emptyTitle:"No accessible documents",emptyMessage:"Check this packet with HR."})+
          '<p>Applicants sign in the Applicant Portal. Document verification is a separate staff action.</p>';
        return;
      }
      if(data.type==="CAREERS_FILE_READY"){
        if(!hasRecruitingAccess())return;
        let url;try{url=new URL(payload.url);}catch{return;}
        if(url.protocol!=="https:")return;
        const link=$("careerReviewFileLink");
        if(link){link.href=url.href;link.hidden=false;link.textContent="Download private attachment (5 minutes)";}
        return;
      }
      if (["CAREERS_BOOTSTRAP", "CAREERS_DATA", "CAREERS_REFRESH_RESULT"].includes(data.type)) {
        if (!hasRecruitingAccess()) return;
        portalState.hr = mergeHrData(portalState.hr, { careers: payload });
        renderPortal({ background:true });
        return;
      }


      if (["HR_STAFF_SAVED", "HR_ORGANIZATION_SAVED", "HR_WIX_RESULT", "HR_BADGE_PRINTED", "HR_BADGE_CONTROL_SAVED", "CAREERS_SAVED", "CAREERS_ACTION_OK"].includes(data.type)) {
        if (data.type.startsWith("CAREERS_") && !hasRecruitingAccess()) return;
        if (data.type.startsWith("HR_") && !hasHrAccess()) return;
        if(data.type==="CAREERS_ACTION_OK"&&payload.snapshot?.id&&canCheckRecruiting()){
          finishReadinessCheck();
          const r=portalState.hr.recruiting;
          r.integrationSnapshots=[payload.snapshot,...r.integrationSnapshots.filter(x=>x.id!==payload.snapshot.id)].slice(0,20);
        }
        if(data.type==="CAREERS_ACTION_OK"&&payload.position?.id){
          hrSelectedJobId=payload.position.id;
          const f=$("careerJobForm");if(f)delete f.dataset.sfDirty;
          const list=portalState.hr.recruiting.jobPostings;
          portalState.hr.recruiting.jobPostings=[{...payload.position,status:payload.position.payload?.status},...list.filter(x=>x.id!==hrSelectedJobId)];
          renderPortal();
        }
        if(data.type==="CAREERS_ACTION_OK"&&payload.employee?.id)post("HR_REFRESH");
        if (payload.item && data.type.startsWith("HR_")) {
          const savedId = hrRecordId(payload.item);
          if (savedId) {
            const remaining = portalState.hr.staff.filter(item => hrRecordId(item) !== savedId);
            portalState.hr = { ...portalState.hr, staff: [payload.item, ...remaining] };
            hrSelectedEmployeeId = savedId;
          }
          hrEmployeeDraftMode = false;
        }
        if (data.type === "HR_STAFF_SAVED" && pendingEmployeeSave) {
          const draft=hrEmployeeDrafts.get(pendingEmployeeSave.key) || {};
          for(const [key,value] of Object.entries(pendingEmployeeSave.values)) if(draft[key]===value) delete draft[key];
          if(Object.keys(draft).length) hrEmployeeDrafts.set(pendingEmployeeSave.key,draft); else hrEmployeeDrafts.delete(pendingEmployeeSave.key);
          pendingEmployeeSave=null;
          const form=$("hrEmployeeForm"); if(form) delete form.dataset.sfDirty;
        }
        const automationWarning = payload.hireAutomation && (payload.hireAutomation.state !== "accepted" || payload.hireAutomation.contactLinked !== true);
        if (activeDialogId && lastActionOrigin?.modal && !automationWarning) closeDialog();
        if (automationWarning && activeDialogId === "candidate-hire") {
          const button=document.querySelector('[form="careerHireForm"]'); if(button){button.disabled=true;button.textContent="Hired";}
        }
        showToast(automationWarning ? "Hire automation needs attention" : "HR action completed", payload.message || "The backend confirmed the update.", automationWarning ? "warning" : "info");
        post(data.type.startsWith("CAREERS_") ? "CAREERS_REFRESH" : "HR_REFRESH", {
          selectedId: hrSelectedEmployeeId || ""
        });
        renderPortal();
        return;
      }

      if (data.type === "HR_SKID_GENERATED") {
        if (!hasHrAccess()) return;
        if (hrSelectedEmployeeId && payload.skId) {
          portalState.hr = {
            ...portalState.hr,
            staff: portalState.hr.staff.map(item => hrRecordId(item) === hrSelectedEmployeeId ? { ...item, skId: payload.skId } : item)
          };
        }
        const input = document.querySelector("[name='skId']");
        if (input) input.value = payload.skId || "";
        showToast("Employee ID generated", payload.skId || "The generated identifier is ready.", "info");
        return;
      }

      if (data.type === "INTRANET_COLLEAGUES") {
        const colleagues = Array.isArray(payload.items)
          ? payload.items
          : Array.isArray(payload.colleagues)
            ? payload.colleagues
            : [];
        portalState.colleagues = colleagues.map(sanitizeColleague).filter(Boolean);
        portalState.colleaguesLoaded = true;
        portalState.directoryError = "";
        if (payload.background !== true) {
          portalState.selectedColleague = null;
          currentView = "directory";
          currentAppId = null;
          history.replaceState(null, "", routeHash("directory"));
        }
        renderPortal({ background:payload.background === true });
        return;
      }

      if (data.type === "INTRANET_PROFILE_SAVED") {
        if (payload.profile) portalState.profile = { ...(portalState.profile || {}), ...payload.profile };
        if (!hasHrAccess()) {
          portalState.hr = normalizeHrData({});
          if (currentView === "hr") {
            currentView = "home";
            history.replaceState(null, "", routeHash("home"));
          }
        }
        if (activeDialogId === "profile-editor") closeDialog();
        showToast("Profile saved", "Your self-service details were saved successfully.");
        post("INTRANET_REFRESH");
        renderPortal();
        return;
      }

      if (data.type === "PAYROLL_PAYMENT_SAVED" || data.type === "PAYROLL_PAYMENT_PREF_SAVED") {
        const saved = payload.item || payload.paymentPreference || {};
        portalState.payroll.paymentPreference = { ...portalState.payroll.paymentPreference, ...saved };
        showToast("Payment preference saved", "Payroll routing details were updated.");
        renderPortal();
        return;
      }


    }

    const defaultWorkspaceData = Object.freeze({
      heading: "Application Data",
      metrics: Object.freeze([]),
      rows: Object.freeze([]),
      columns: Object.freeze([])
    });

    const profileTabs = [
      ["personal", "Personal Information"],
      ["employment", "Employment Information"],
      ["time", "Time Off"],
      ["license", "License & Certs"],
      ["talent", "Talent Profile"],
      ["scorecard", "Scorecard"],
      ["notes", "Notes"],
      ["compensation", "Compensation Statement"]
    ];

    const profileFieldGroups = [
      {
        id: "national",
        tab: "personal",
        title: "National ID Information",
        control: "HR controlled",
        fields: [
          ["National ID Country", ["nationalIdCountry", "nationalIdCountryCode"]],
          ["National ID Type", ["nationalIdType"]],
          ["National ID / Last 4", ["nationalIdLast4", "nationalIdNumberLast4", "nationalId"]],
          ["Passport Country", ["passportCountry", "passportIssuingCountry"]],
          ["Passport Number / Last 4", ["passportNumberLast4", "passportLast4", "passportNumber"]],
          ["Passport Issue Date", ["passportIssueDate"]],
          ["Passport Expiry Date", ["passportExpiryDate", "passportExpirationDate"]],
          ["Work Permit Type", ["workPermitType", "visaType"]],
          ["Work Permit / Visa Number", ["workPermitNumberLast4", "workPermitLast4", "workPermitNumber", "visaNumber"]],
          ["Work Permit Issue Date", ["workPermitIssueDate"]],
          ["Work Permit Expiry Date", ["workPermitExpiryDate", "visaExpiryDate"]],
          ["Work Eligibility Status", ["workEligibilityStatus", "visaStatus"]]
        ]
      },
      {
        id: "address",
        tab: "personal",
        title: "Address & Contact Information",
        control: "Employee self-service + HR controlled",
        fields: [
          ["Effective As Of", ["addressEffectiveDate", "homeAddressEffectiveDate", "effectiveDate"]],
          ["Address Type", ["addressType"]],
          ["Residential Street", ["homeAddressStreet", "street", "addressLine1", "mailingAddressLine1"]],
          ["Address Line 2", ["homeAddressLine2", "addressLine2", "mailingAddressLine2"]],
          ["City", ["homeAddressCity", "city", "mailingCity"]],
          ["State / Province", ["homeAddressState", "state", "province", "mailingState"]],
          ["Postal / ZIP", ["homeAddressPostalCode", "postalCode", "zip", "mailingPostalCode"]],
          ["Country", ["homeAddressCountry", "country", "mailingCountry"]],
          ["Personal Mobile", ["phone", "personalMobile", "mobilePhone", "personalPhone"]],
          ["Personal Email", ["personalEmail", "primaryContactEmail"]],
          ["Corporate Email", ["corporateEmailAddress", "workEmail", "companyEmail"]]
        ]
      },
      {
        id: "personal",
        tab: "personal",
        title: "Personal & Emergency Information",
        control: "Employee self-service + HR controlled",
        fields: [
          ["First Name", ["firstName"]],
          ["Middle Name", ["middleName"]],
          ["Last Name", ["lastName"]],
          ["Full Name", ["fullName", "displayName", "name"]],
          ["Preferred Name", ["preferredName"]],
          ["Formal Name", ["formalName"]],
          ["Emergency Contact Name", ["emergencyContactName"]],
          ["Emergency Relationship", ["emergencyContactRelationship"]],
          ["Emergency Priority Phone", ["emergencyContactPhone"]],
          ["Second Emergency Contact", ["emergencyContact2Name", "emergencyContact2Relationship", "emergencyContact2Phone"]]
        ]
      },
      {
        id: "employment",
        tab: "employment",
        title: "Employment Information",
        control: "HR controlled",
        fields: [
          ["SK-ID", ["skId", "skID", "staffId"]],
          ["Role", ["role", "position", "systemRole"]],
          ["Job Title", ["jobTitle", "positionTitle", "title"]],
          ["Job Code", ["jobCode", "roleId"]],
          ["Assigned Department", ["assignedDepartment", "department", "departmentName"]],
          ["Department Code", ["departmentCode", "departmentId"]],
          ["Assigned Base", ["assignedBase", "station", "base", "baseAirportIata"]],
          ["Base Code", ["baseCode", "assignedBaseId"]],
          ["Base Airport IATA", ["baseAirportIata", "stationIata"]],
          ["Current Base Seniority Date", ["currentBaseSeniorityDate", "baseSeniorityDate"]],
          ["Date of Hire", ["hireDate", "startDate", "employmentStartDate"]],
          ["Home Base", ["homeBase"]],
          ["Deployment Destination", ["deploymentDestination"]],
          ["Deployment Start Date", ["deploymentStartDate"]],
          ["Deployment End Date", ["deploymentEndDate"]],
          ["Accommodation Location", ["accommodationLocation"]],
          ["Contract Type", ["contractType"]],
          ["Season", ["deploymentSeason"]],
          ["Employment Status", ["employmentStatus", "status", "activeStatus"]],
          ["Classification Status", ["classificationStatus"]],
          ["Manager Name", ["managerName", "reportsToName"]],
          ["Manager SK-ID", ["managerSkId", "managerEmployeeId"]],
          ["Manager Email", ["managerEmail", "reportsTo"]],
          ["Access Role", ["accessRole", "alteaAccessRole"]],
          ["Permission Preset", ["permissionPreset", "accessPreset"]],
          ["Company / Legal Entity", ["company", "legalEntity", "businessUnit"]],
          ["Cost Center", ["costCenter", "costCentre"]],
          ["Employment Country", ["employmentCountry", "countryOfEmployment"]],
          ["Tax Country", ["taxCountry"]],
          ["Tax Region", ["taxRegion"]],
          ["Standard Weekly Hours", ["standardWeeklyHours", "weeklyHours", "contractedHours", "hoursPerWeek"]],
          ["Contracted Monthly Hours", ["contractedMonthlyHours", "monthlyContractHours"]],
          ["FTE Percent", ["ftePercent", "fte", "fullTimeEquivalent"]],
          ["Roster Group", ["rosterGroup", "scheduleGroup"]]
        ]
      },
      {
        id: "attendance",
        tab: "time",
        title: "Time & Attendance Ledger",
        control: "My Roster controlled",
        fields: [
          ["This Month Clocked Hours", ["monthlyClockedHours", "currentMonthHours", "rosterMonthlyHours", "clockedHoursMonth"]],
          ["Approved Hours", ["approvedHours", "monthlyApprovedHours"]],
          ["Scheduled Hours", ["scheduledHours", "monthlyScheduledHours"]],
          ["Accumulated Overtime", ["accumulatedOvertime", "overtimeHours", "monthlyOvertimeHours", "totalOvertimeHours"]],
          ["Night-Shift Premium Hours", ["nightShiftPremiumHours", "nightPremiumHours", "monthlyNightHours"]],
          ["Holiday Hours", ["holidayHours", "monthlyHolidayHours"]],
          ["Holiday Pay Multiplier", ["holidayPayMultiplier", "holidayMultiplier", "holidayPayRate"]],
          ["Absence Hours", ["absenceHours", "monthlyAbsenceHours"]],
          ["Late Minutes", ["lateMinutes", "monthlyLateMinutes"]],
          ["Missed Punch Count", ["missedPunchCount", "monthlyMissedPunches"]],
          ["Manager Correction Required", ["managerCorrectionRequired", "timeCorrectionRequired"]],
          ["Exact Clocked Time Stamps", ["clockedTimeStamps", "lastClockEvents", "timeClockLogs", "myRosterLogs"]],
          ["Last Roster Sync", ["lastRosterSyncAt", "lastSyncedAt"]]
        ]
      },
      {
        id: "time-off",
        tab: "time",
        title: "Time Off Balances",
        control: "My Roster controlled",
        fields: [
          ["Annual Leave Hours", ["annualLeaveHours", "vacationBalanceHours"]],
          ["Personal Leave Hours", ["personalLeaveHours"]],
          ["Sick Leave Hours", ["sickLeaveHours"]],
          ["Holiday Balance Hours", ["holidayBalanceHours"]],
          ["Unpaid Leave Hours", ["unpaidLeaveHours"]],
          ["Balance As Of", ["timeOffAsOfDate", "asOfDate"]]
        ]
      },
      {
        id: "license",
        tab: "license",
        title: "Licenses, Badges & Clearances",
        control: "HR / airport authority controlled",
        fields: [
          ["Airport Badge Required", ["airportBadgeRequired"]],
          ["Airport Security Badge Status", ["airportBadgeStatus", "airportSecurityBadgeStatus", "securityBadgeStatus", "badgeStatus"]],
          ["Airport Badge Authority", ["airportBadgeAuthority", "airportAuthority", "badgeAuthority", "authority"]],
          ["Airport Badge Number / Last 4", ["airportBadgeNumberLast4", "airportSecurityBadgeNumber", "badgeNumber", "badgeId"]],
          ["Airport Badge Issue Date", ["airportBadgeIssueDate", "airportSecurityBadgeIssue"]],
          ["Airport Badge Expiry Date", ["airportBadgeExpiryDate", "airportSecurityBadgeExpiry", "badgeExpiry"]],
          ["Avinor Badge Status", ["avinorBadgeStatus"]],
          ["Avinor Badge Expiry", ["avinorBadgeExpiry", "avinorBadgeExpiryDate"]],
          ["Swedavia Badge Status", ["swedaviaBadgeStatus"]],
          ["Swedavia Badge Expiry", ["swedaviaBadgeExpiry", "swedaviaBadgeExpiryDate"]],
          ["Airport Duty Certification", ["airportDutyCertified", "airportDutyCertification", "airportDutyCert"]],
          ["Airport Duty Cert Expiry", ["airportDutyCertExpiry"]],
          ["Tours Certification", ["tourGuideCertified", "tourCertification", "toursCertification"]],
          ["Tours Cert Country", ["tourGuideCertCountry", "tourCertCountry"]],
          ["Tours Cert Expiry", ["tourGuideCertExpiry", "tourCertExpiry"]],
          ["First Aid Certified", ["firstAidCertified"]],
          ["First Aid Expiry", ["firstAidExpiry"]],
          ["Driver License Required", ["driverLicenseRequired"]],
          ["Driver License Class", ["driverLicenseClass", "drivingLicenseClass"]],
          ["Driver License Expiry", ["driverLicenseExpiry", "drivingLicenseExpiry"]],
          ["Background Check Status", ["backgroundCheckStatus", "securityVettingStatus"]],
          ["Background Check Date", ["backgroundCheckDate", "securityVettingDate"]],
          ["Background Check Expiry", ["backgroundCheckExpiryDate", "backgroundCheckExpiry"]],
          ["Criminal Record Clearance Status", ["criminalRecordClearanceStatus", "criminalRecordClearance", "backgroundClearanceCertificate"]],
          ["Criminal Record Clearance Expiry", ["criminalRecordClearanceExpiryDate"]]
        ]
      },
      {
        id: "talent",
        tab: "talent",
        title: "Talent Profile",
        control: "HR controlled",
        fields: [
          ["Skills", ["skills", "skillTags"]],
          ["Languages", ["languages"]],
          ["Training Status", ["trainingStatus", "trainingCompleted"]],
          ["Certifications", ["certifications", "licenses", "licenseCerts"]],
          ["Career Level", ["careerLevel", "grade", "payGrade"]],
          ["Talent Tags", ["talentTags"]],
          ["Mobility Preference", ["mobilityPreference"]],
          ["Development Plan", ["developmentPlan"]],
          ["Training Notes", ["trainingNotes"]]
        ]
      },
      {
        id: "scorecard",
        tab: "scorecard",
        title: "Scorecard & Reviews",
        control: "Manager controlled",
        fields: [
          ["Scorecard", ["scorecard", "scorecardStatus"]],
          ["Last Review", ["lastReviewDate", "performanceReviewDate"]],
          ["Next Review", ["nextReviewDate"]],
          ["Performance Rating", ["performanceRating", "rating"]],
          ["Goals", ["goals", "currentGoals", "okr"]],
          ["Manager Feedback", ["managerFeedback", "reviewNotes"]],
          ["Safety Score", ["safetyScore"]],
          ["Attendance Score", ["attendanceScore"]],
          ["Customer Service Score", ["customerServiceScore"]]
        ]
      },
      {
        id: "notes",
        tab: "notes",
        title: "Supervisor Notes & Official Records",
        control: "HR and supervisor controlled",
        fields: [
          ["Supervisor Notes", ["supervisorNotes"]],
          ["HR Notes", ["hrNotes", "notes", "internalNotes"]],
          ["Operational Audit Notes", ["operationalAuditNotes", "auditNotes"]],
          ["Safety Compliance Checks", ["safetyComplianceChecks", "safetyComplianceNotes"]],
          ["Disciplinary Records", ["disciplinaryRecords", "disciplinaryNotes"]],
          ["Official Manager Correction Notes", ["managerCorrectionNotes"]],
          ["Last Profile Review Date", ["lastProfileReviewDate"]],
          ["Last Updated By", ["lastUpdatedBy"]],
          ["Last Updated At", ["lastUpdatedAt"]]
        ]
      },
      {
        id: "access",
        tab: "notes",
        title: "Access & Permissions",
        control: "System controlled",
        fields: [
          ["Active", ["active"]],
          ["Can Manage", ["canManage", "isManager", "manager"]],
          ["Is Admin", ["isAdmin"]],
          ["Is HR", ["isHr", "isHR"]],
          ["Is Payroll Admin", ["isPayrollAdmin"]],
          ["Can Use Payroll", ["canUsePayroll"]],
          ["Can Use My Roster", ["canUseMyRoster"]],
          ["Can Use GroupTalk", ["canUseGroupTalk"]],
          ["Can Use Inventory", ["canUseInventory"]],
          ["Can Use Policies", ["canUsePolicies"]],
          ["Allowed Apps", ["allowedApps", "apps", "appAccess"]],
          ["Permission Groups", ["permissionGroups", "groups"]],
          ["Permissions", ["permissions", "permissionKeys", "accessRights"]],
          ["Access Level", ["accessLevel"]],
          ["GroupTalk Groups", ["groupTalkGroups", "pttGroups"]]
        ]
      },
      {
        id: "compensation",
        tab: "compensation",
        title: "Compensation Statement",
        control: "Payroll controlled · read-only in SuccessFactors",
        fields: [
          ["Annual Salary", ["salaryAnnual", "salary", "annualSalary", "baseSalary"]],
          ["Hourly Base Rate", ["hourlyBaseRate", "hourlyRate", "ratePerHour"]],
          ["Hourly Base Wage Tier", ["hourlyBaseWageTier", "wageTier"]],
          ["Currency", ["currency", "payCurrency"]],
          ["Pay Frequency", ["payFrequency", "paySchedule"]],
          ["Pay Grade", ["payGrade", "grade"]],
          ["Overtime Eligible", ["overtimeEligible"]],
          ["Night Shift Eligible", ["nightShiftEligible"]],
          ["Holiday Pay Eligible", ["holidayPayEligible"]],
          ["Tax Withholding Profile", ["taxWithholdingProfileStatus", "taxWithholdingStatus", "taxProfileStatus"]],
          ["SKANDI Club Perk Balance", ["skandiClubBalance", "skandiClubPerkBalance", "clubPerkBalance"]],
          ["Uniform Allowance Balance", ["uniformAllowanceBalance", "uniformBalance"]],
          ["Payroll Provider", ["payrollProvider"]],
          ["Payroll Provider Employee ID", ["payrollProviderEmployeeId", "payrollId", "payrollNumber"]],
          ["Payment Setup Status", ["paymentSetupStatus", "directDepositStatus", "usDirectDepositStatus", "sePayrollRoutingStatus"]],
          ["Payment Method", ["paymentMethod"]],
          ["Bank Name", ["bankName", "usBankName", "seBankName"]],
          ["Account Type", ["accountType", "usAccountType"]],
          ["SE Clearing Number", ["seClearingNumber", "bankClearingNumber", "clearingNumber"]],
          ["SE Account Number / Last 4", ["seAccountNumberLast4", "bankAccountNumberLast4", "accountNumberLast4"]],
          ["US Routing Number / Last 4", ["usRoutingNumberLast4", "routingLast4", "routingNumberLast4"]],
          ["US Account Number / Last 4", ["usAccountNumberLast4", "accountLast4", "accountNumberLast4"]],
          ["Last Payroll Sync", ["lastPayrollSyncAt"]]
        ]
      }
    ];

    const editableProfileFields = [
      { key: "preferredName", label: "Preferred name", autocomplete: "nickname" },
      { key: "personalEmail", label: "Personal email", type: "email", autocomplete: "email" },
      { key: "phone", label: "Mobile phone", autocomplete: "tel" },
      { key: "homeAddressStreet", label: "Home address street", autocomplete: "street-address" },
      { key: "homeAddressCity", label: "City", autocomplete: "address-level2" },
      { key: "homeAddressState", label: "State / Province", autocomplete: "address-level1" },
      { key: "homeAddressPostalCode", label: "Postal / ZIP", autocomplete: "postal-code" },
      { key: "homeAddressCountry", label: "Country", autocomplete: "country-name" },
      { key: "emergencyContactName", label: "Emergency contact name", autocomplete: "off" },
      { key: "emergencyContactRelationship", label: "Emergency relationship", autocomplete: "off" },
      { key: "emergencyContactPhone", label: "Emergency phone", autocomplete: "off" }
    ];

    /* =========================================================
       Icon utility (self-contained line icons)
       ========================================================= */
    const iconPaths = {
      home: '<path d="M3 10.8 12 3l9 7.8"/><path d="M5.5 9.5V21h13V9.5"/><path d="M9.5 21v-7h5v7"/>',
      task: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 8 1.5 1.5L12 7"/><path d="M14 9h3"/><path d="m8 14 1.5 1.5L12 13"/><path d="M14 15h3"/>',
      apps: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
      news: '<path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V5"/><path d="M3 5v12a1 1 0 0 0 2 0V6a2 2 0 0 1 2-2"/><path d="M9 8h8"/><path d="M9 12h8"/><path d="M9 16h5"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
      bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
      chevronDown: '<path d="m7 10 5 5 5-5"/>',
      arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
      arrowLeft: '<path d="M19 12H5"/><path d="m11 18-6-6 6-6"/>',
      close: '<path d="m6 6 12 12"/><path d="m18 6-12 12"/>',
      check: '<path d="m5 12 4 4L19 6"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>',
      calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4"/><path d="M8 3v4"/><path d="M3 10h18"/><path d="M8 14h3"/><path d="M13 14h3"/>',
      document: '<path d="M6 2h8l4 4v16H6z"/><path d="M14 2v5h5"/><path d="M9 12h6"/><path d="M9 16h6"/>',
      bus: '<rect x="4" y="3" width="16" height="17" rx="3"/><path d="M7 7h10v6H7z"/><path d="M4 13h16"/><path d="M7 20v2"/><path d="M17 20v2"/><circle cx="8" cy="17" r="1"/><circle cx="16" cy="17" r="1"/>',
      money: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h.01"/><path d="M17 15h.01"/><circle cx="12" cy="12" r="3"/>',
      vacation: '<path d="M4 11h16"/><path d="M6 11 8 5h8l2 6"/><path d="M5 11v8"/><path d="M19 11v8"/><path d="M3 19h18"/><path d="M9 15h6"/>',
      users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      dashboard: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 10h18"/><path d="M10 21V10"/><path d="m14 16 2-2 2 2"/>',
      chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21h-4v-.09A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3v-4h.09A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.09A1.7 1.7 0 0 0 15.4 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.18.36.54.75 1 .9.18.06.36.1.6.1h.09v4H21a1.7 1.7 0 0 0-1.6 1z"/>',
      shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-5"/>',
      payroll: '<path d="M6 2h12v20H6z"/><path d="M9 6h6"/><path d="M9 10h2"/><path d="M13 10h2"/><path d="M9 14h2"/><path d="M13 14h2"/><path d="M9 18h6"/>',
      learning: '<path d="m3 10 9-5 9 5-9 5z"/><path d="M7 13v4c3 2 7 2 10 0v-4"/><path d="M21 10v6"/>',
      profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
      directory: '<path d="M4 4h16v16H4z"/><path d="M8 8h8"/><path d="M8 12h8"/><path d="M8 16h5"/>',
      heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8z"/>',
      star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
      warning: '<path d="M10.3 3.7 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7h.01"/>',
      help: '<circle cx="12" cy="12" r="9"/><path d="M9.7 9a2.5 2.5 0 1 1 3.8 2.1c-1 .6-1.5 1.1-1.5 2.4"/><path d="M12 17h.01"/>',
      megaphone: '<path d="m3 11 14-6v14L3 13z"/><path d="M11 16v4H7l-2-7"/><path d="M20 9v6"/>',
      filter: '<path d="M4 5h16"/><path d="M7 12h10"/><path d="M10 19h4"/>',
      more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
      lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
      code: '<path d="m8 9-4 3 4 3"/><path d="m16 9 4 3-4 3"/><path d="m14 5-4 14"/>',
      logout: '<path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M21 3v18h-7"/>',
      download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
      plus: '<path d="M12 5v14"/><path d="M5 12h14"/>'
    };

    function icon(name, size = 20, extraClass = "") {
      const path = iconPaths[name] || iconPaths.apps;
      const filled = name === "star" && extraClass.includes("filled");
      return '<svg class="' + extraClass + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="' + (filled ? "currentColor" : "none") + '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + "</svg>";
    }

    function escapeHtml(value) {
      return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
    }

    function catalogRoleByTitle(title = "") {
      const normalized = String(title || "").trim().toLowerCase();
      if (!normalized) return null;
      return orgCatalog().roles.find(role => String(role.title || "").trim().toLowerCase() === normalized) || null;
    }

    function canonicalOrgContext(profile = getProfile()) {
      const catalog = orgCatalog();
      const explicitRoleId = String(profile.roleId || profile.jobRoleId || profile.hrRoleId || profile.canonicalRoleId || "").trim().toUpperCase();
      const title = profile.jobTitle || profile.positionTitle || profile.position || profile.role || "";
      const roleMeta = catalog.roles.find(role => [role.role_id, role.job_code].map(value => String(value || "").toUpperCase()).includes(explicitRoleId)) || catalogRoleByTitle(title) || null;

      let departmentId = String(profile.departmentId || profile.assignedDepartmentId || profile.hrDepartmentId || roleMeta?.department_id || "").trim().toUpperCase();
      let departmentCode = String(profile.departmentCode || profile.assignedDepartmentCode || roleMeta?.department_code || "").trim().toUpperCase();
      const departmentText = String(profile.assignedDepartment || profile.department || profile.departmentName || "").trim();
      let departmentMeta = catalog.departments.find(d => String(d.id || "").toUpperCase() === departmentId) || null;
      if (!departmentMeta && departmentCode) departmentMeta = catalog.departments.find(d => String(d.code || "").toUpperCase() === departmentCode) || null;
      if (!departmentMeta && departmentText) departmentMeta = catalog.departments.find(d => String(d.name || "").toLowerCase() === departmentText.toLowerCase()) || null;
      if (departmentMeta) { departmentId = departmentMeta.id || departmentId; departmentCode = departmentMeta.code || departmentCode; }

      let baseCode = String(profile.baseCode || profile.baseMarketCode || profile.baseId || profile.assignedBaseId || "").trim().toUpperCase();
      const baseText = String(profile.assignedBase || profile.station || profile.base || profile.location || "").trim();
      let baseMeta = catalog.bases.find(b => String(b.code || "").toUpperCase() === baseCode) || null;
      if (!baseMeta && baseText) {
        const needle = baseText.toLowerCase();
        baseMeta = catalog.bases.find(b => [b.name,b.city,b.airport_iata,b.destination_code,b.code].some(v => String(v || "").toLowerCase() === needle)) || null;
      }
      if (baseMeta) baseCode = String(baseMeta.code || baseCode).toUpperCase();

      const accessRole = String(profile.alteaAccessRole || profile.accessRole || profile.systemAccessRole || profile.operationalAccessRole || roleMeta?.default_access_role || "").trim().toUpperCase();
      const explicitPreset = String(profile.permissionPreset || profile.accessPreset || roleMeta?.permission_preset_id || "").trim();
      const accessMeta = catalog.accessRoles.find(item => String(item.access_role_code || item.code || "").toUpperCase() === accessRole) || null;
      const tokens = profileAccessTokens(profile);

      return {
        companyCode: String(profile.companyCode || catalog.companyCode || SKANDI_COMPANY_CODE).trim().toUpperCase(),
        roleId: explicitRoleId || roleMeta?.role_id || roleMeta?.job_code || "",
        roleMeta,
        jobTitle: title || roleMeta?.title || "Employee",
        jobLevel: profile.jobLevel || roleMeta?.level || "",
        departmentId,
        departmentCode,
        departmentName: departmentMeta?.name || departmentText || "",
        departmentMeta,
        division: profile.orgDivision || departmentMeta?.division || "",
        baseCode,
        baseName: baseMeta?.name || baseText || "",
        baseMeta,
        destinationCode: String(profile.destinationCode || profile.assignedDestinationCode || baseMeta?.destination_code || "").trim().toUpperCase(),
        countryCode: String(profile.countryCode || profile.employmentCountryCode || baseMeta?.country_code || "").trim().toUpperCase(),
        accessRole,
        accessMeta,
        permissionPreset: explicitPreset,
        suggestedAccessRole: roleMeta?.default_access_role || "",
        suggestedPermissionPreset: roleMeta?.permission_preset_id || "",
        permissions: tokens,
        managerName: profile.managerName || profile.reportsToName || ""
      };
    }

    function normalizedSet(values = []) {
      return new Set(normalizeList(values).map(value => String(value).trim().toLowerCase()).filter(Boolean));
    }

    function audienceIntersects(required = [], actual = []) {
      if (!required?.length) return true;
      const have = normalizedSet(actual);
      return required.some(value => have.has(String(value).trim().toLowerCase()));
    }

    function scopeAllows(item) {
      if (!currentUserRole || !portalState.connected) return false;
      const profile = getProfile();
      const ctx = canonicalOrgContext(profile);
      const allowedPersonas = Array.isArray(item?.allowedRoles) ? item.allowedRoles : [];
      if (allowedPersonas.length && !allowedPersonas.includes(currentUserRole)) return false;

      if (!audienceIntersects(item.allowedRoleIds, [ctx.roleId])) return false;
      if (!audienceIntersects(item.allowedDepartmentIds, [ctx.departmentId])) return false;
      if (!audienceIntersects(item.allowedDepartmentCodes, [ctx.departmentCode])) return false;
      if (!audienceIntersects(item.allowedBaseCodes, [ctx.baseCode, ctx.baseName, ctx.baseMeta?.city, ctx.baseMeta?.iata])) return false;
      if (!audienceIntersects(item.allowedDestinationCodes, [ctx.destinationCode])) return false;
      if (!audienceIntersects(item.allowedCountries, [ctx.countryCode])) return false;
      // Access roles must be explicit in the authenticated profile. The codebook's
      // suggested access role is NEVER treated as an entitlement.
      if (!audienceIntersects(item.allowedAccessRoles, [ctx.accessRole])) return false;
      if (item.permissionAny?.length && !item.permissionAny.some(permission => ctx.permissions.includes(String(permission).trim().toLowerCase()))) return false;
      if (item.permissionAll?.length && !item.permissionAll.every(permission => ctx.permissions.includes(String(permission).trim().toLowerCase()))) return false;
      return true;
    }

    function roleAllows(item) {
      return scopeAllows(item);
    }

    function roleItems(collection) {
      return collectionItems(collection).filter(scopeAllows);
    }

    function getRole() {
      const base = roles[currentUserRole] || {
        key: "",
        label: "Employee",
        shortLabel: "Employee",
        greeting: "Your SKANDI workday, people, tools, and company updates in one place."
      };
      const profile = getProfile();
      const ctx = canonicalOrgContext(profile);
      const fullName = profile.fullName || profile.displayName || [profile.firstName, profile.lastName].filter(Boolean).join(" ") || "Employee";
      const firstName = profile.preferredName || profile.firstName || "";
      const initials = [profile.firstName, profile.lastName]
        .filter(Boolean)
        .map(value => String(value).charAt(0))
        .join("")
        .slice(0, 2)
        .toUpperCase() || (portalState.connected ? fullName.slice(0, 2).toUpperCase() : "—");
      return {
        ...base,
        userName: fullName,
        firstName,
        initials,
        photoUrl: recordPhoto(profile),
        title: ctx.jobTitle || "Employee",
        employeeId: profile.employeeId || profile.employeeNumber || profile.skId || "—",
        location: ctx.baseName || profile.assignedBase || profile.station || profile.base || "—",
        org: ctx
      };
    }

    function newsAudienceLabel(item = {}) {
      const ctx = canonicalOrgContext();
      if (item.allowedRoleIds?.length) return "Your role";
      if (item.allowedDepartmentIds?.length || item.allowedDepartmentCodes?.length) return ctx.departmentCode ? `${ctx.departmentCode} Department` : "Department";
      if (item.allowedBaseCodes?.length) return ctx.baseCode ? ctx.baseCode : "Local update";
      if (item.allowedDestinationCodes?.length) return ctx.destinationCode ? ctx.destinationCode : "Destination";
      if (item.allowedAccessRoles?.length) return "Operations";
      return "Company";
    }

    function appRelevanceScore(app, ctx = canonicalOrgContext()) {
      let score = favoriteApps.has(app.id) ? 100 : 0;
      const text = `${app.title} ${app.subtitle} ${app.group} ${app.tag}`.toLowerCase();
      const deptKeywords = {
        EXE:["management","strategy","people","finance","operations"], STR:["project","strategy","document","expense"], WPS:["workplace","badge","service","mail"],
        COM:["sales","reservation","booking","pnr","crm"], PRD:["inventory","hotel","tour","product","supplier"], REV:["inventory","pricing","revenue"],
        RSV:["reservation","booking","pnr","sales"], TKT:["ticket","gds","document","pnr"], OCC:["altea","operations","flight","irrop","dispatch"],
        CEX:["support","guest","claim","mail"], LOY:["club","crm","loyalty"], MKT:["media","voy","news","brand"],
        TEC:["system","service","technology","admin"], SEC:["security","privacy","policy","audit"], FIN:["finance","payroll","payment"],
        LGL:["legal","policy","docunet","risk"], SAF:["safety","operations","policy","incident"], HR:["hr","people","payroll","roster","training","uniform"],
        RET:["uniform","inventory","store"], RDO:["destination","altea","operations","grouptalk"], GSO:["destination","guest","altea","grouptalk"],
        APO:["departure","airport","dcs","flight","altea"], GTR:["transfer","coach","fleet","dispatch","altea"], HTO:["hotel","tour","activity","destination","altea"]
      };
      (deptKeywords[ctx.departmentCode] || []).forEach(keyword => { if (text.includes(keyword)) score += 8; });
      const accessKeywords = {
        SALES_AGENT:["sales","reservation","booking","pnr"], OCC_CONTROLLER:["operations","flight","irrop","altea"], DESTINATION_CONTROLLER:["destination","hotel","tour","transfer","altea"],
        DCS_AGENT:["airport","departure","dcs","flight"], DISPATCHER:["dispatch","fleet","transfer"], GUIDE:["my day","destination","grouptalk"], FIELD_STAFF:["my day","roster","grouptalk"],
        HR_ADMIN:["hr","people","payroll"], HR_MANAGER:["hr","people","performance"], INVENTORY_ADMIN:["inventory","product"], UNIFORM_MANAGER:["uniform"]
      };
      (accessKeywords[ctx.accessRole] || []).forEach(keyword => { if (text.includes(keyword)) score += 10; });
      if (app.allowedRoleIds?.length) score += 20;
      if (app.allowedDepartmentIds?.length || app.allowedDepartmentCodes?.length) score += 15;
      if (app.allowedBaseCodes?.length) score += 12;
      return score;
    }

    function recommendedApps(limit = 8) {
      const apps = roleItems("applicationTiles").slice();
      return apps.sort((a,b) => appRelevanceScore(b) - appRelevanceScore(a) || a.title.localeCompare(b.title)).slice(0, limit);
    }

    function priorityBadge(priority) {
      if (priority === "high") return '<span class="status-badge error">High priority</span>';
      if (priority === "medium") return '<span class="status-badge warning">Due soon</span>';
      return '<span class="status-badge info">Assigned</span>';
    }

    function statusBadge(value) {
      const normalized = String(value).toLowerCase();
      let type = "neutral";
      if (/complete|ready|available|approved|assigned|on time|filed|sent|current|passed/.test(normalized)) type = "success";
      if (/attention|exception|review|open|validation|pending|acknowledgment|needs action/.test(normalized)) type = "warning";
      if (/critical|failed|overdue/.test(normalized)) type = "error";
      return '<span class="status-badge ' + type + '">' + escapeHtml(value) + "</span>";
    }

    function navItems() {
      const items = [
        { id: "home", label: "Employee Central", icon: "home" }
      ];
      if (!portalState.connected) return items;
      const connectedItems = [
        ...items,
        { id: "tasks", label: "My Work", icon: "task" },
        { id: "profile", label: "My Profile", icon: "profile" },
        { id: "directory", label: "Colleagues", icon: "directory" }
      ];
      if (hasHrAccess() && portalState.hr.authorized !== false) {
        connectedItems.push({ id: "hr", label: "HR Administration", icon: "lock" });
      }
      return connectedItems;
    }

    function routeHash(view, appId = null) {
      if (view === "app" && appId) return "#/app/" + encodeURIComponent(appId);
      if (view === "hr") {
        const moduleId = currentHrView || allowedHrModules()[0]?.[0] || "workforce";
        return "#/hr/" + encodeURIComponent(moduleId);
      }
      return "#/" + view;
    }

    const rememberedWorkspaceViews = new Set(["home", "tasks", "profile", "directory"]);
    function workspacePreferenceKey() {
      const id = String(portalState.profile?.agentUserId || portalState.profile?.id || "");
      if (!portalState.connected || !id) return "";
      // Two independent hashes keep employee identifiers and content out of storage.
      let a = 2166136261, b = 2246822519;
      for (let i = 0; i < id.length; i++) { a = Math.imul(a ^ id.charCodeAt(i), 16777619); b = Math.imul(b ^ id.charCodeAt(i), 3266489917); }
      return "ria.workspace.view." + (a >>> 0).toString(36) + "." + (b >>> 0).toString(36);
    }
    function rememberWorkspaceView(view) {
      if (!rememberedWorkspaceViews.has(view)) return;
      const key = workspacePreferenceKey();
      if (key) { try { localStorage.setItem(key, view); } catch (_) {} }
    }
    function restoreWorkspaceView() {
      if (window.location.hash && window.location.hash !== "#/") return;
      const key = workspacePreferenceKey();
      if (!key) return;
      try { const view = localStorage.getItem(key); if (rememberedWorkspaceViews.has(view)) history.replaceState(null, "", routeHash(view)); } catch (_) {}
    }

    function setRoute(view, appId = null, replace = false) {
      if (!portalState.connected && view !== "home") {
        view = "home";
        appId = null;
      }
      if (view === "hr") {
        const modules = allowedHrModules();
        if (!modules.length || portalState.hr.authorized === false) {
          view = "home";
          appId = null;
        } else if (!canAccessHrModule(currentHrView)) {
          currentHrView = modules[0][0];
        }
      }
      if (["app","apps","news"].includes(view)) { view="home"; appId=null; }
      currentView = view;
      EC.entered(view);
      currentAppId = appId;
      rememberWorkspaceView(view);
      const nextHash = routeHash(view, appId);
      if (window.location.hash !== nextHash) {
        if (replace) {
          history.replaceState(null, "", nextHash);
        } else {
          history.pushState(null, "", nextHash);
        }
      }
      closeShellPopovers();
      renderPortal();
      const workspaceScroller = $("skandi-app-root");
      const scrollBehavior = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "auto" : "smooth";
      if (workspaceScroller && workspaceScroller.scrollHeight > workspaceScroller.clientHeight) {
        if (typeof workspaceScroller.scrollTo === "function") workspaceScroller.scrollTo({ top: 0, behavior: scrollBehavior });
        else workspaceScroller.scrollTop = 0;
      } else {
        window.scrollTo({ top: 0, behavior: scrollBehavior });
      }
    }

    function parseRoute() {
      if (!portalState.connected) {
        currentView = "home";
        currentAppId = null;
        return;
      }
      const raw = window.location.hash.replace(/^#\/?/, "");
      const parts = raw.split("/").filter(Boolean);
      const validViews = ["home", "tasks", "profile", "directory", ...EC.links().map(([k])=>k).filter(k=>!k.includes(":") && k!=="onboarding")];
      const modules = allowedHrModules();
      if (modules.length && portalState.hr.authorized !== false) validViews.push("hr");

      if (parts[0] === "hr" && validViews.includes("hr")) {
        const requestedModule = decodeURIComponent(parts[1] || "");
        currentHrView = canAccessHrModule(requestedModule)
          ? requestedModule
          : (modules[0]?.[0] || "workforce");
        currentView = "hr";
        currentAppId = null;
        return;
      }

      currentView = validViews.includes(parts[0]) ? parts[0] : "home";
      currentAppId = null;
    }

    function closeMobileMenu() {
      $("ecMenu")?.removeAttribute("open");
      if($("globalSearch"))$("globalSearch").value="";
      updateGlobalSearch("");
    }

    function closeShellPopovers() {
      closeMobileMenu();
      notificationsOpen = false;
      profileOpen = false;
      mobileSearchOpen = false;
    }

    /* =========================================================
       Rendering: shell, home, lists and app workspaces
       ========================================================= */
    // Employee Central uses the existing staff bridge and page navigation.
    // Request IDs, drafts and all employee data stay in this authenticated iframe.
    const EC = (() => {
      const h = value => escapeHtml(value ?? "");
      const kindNames = { ASSIGNMENT:"Job change", BENEFIT:"Benefits", COMPENSATION:"Compensation", OFFBOARDING:"Offboarding",
        SUCCESSION:"Succession", GOAL:"Goals", DEVELOPMENT:"Development", FEEDBACK:"Feedback", REVIEW:"Performance", LEARNING:"Learning" };
      const labels = { APPROVE:"Approve", SEND_BACK:"Send back", DECLINE:"Decline", WITHDRAW:"Withdraw", RESUBMIT:"Resubmit",
        DELEGATE:"Delegate", ESCALATE:"Escalate to HR", COMMENT:"Comment", UPDATE:"Update progress", SUBMIT:"Submit for review",
        VERIFY:"Verify completion", RETURN:"Return for revision", ACKNOWLEDGE:"Acknowledge", COMPLETE:"Complete",
        CONFIRM:"Record fulfillment", RECHECK:"Recheck", APPLY:"Activate now" };
      const finish = new Set(["APPLIED","COMPLETED","WITHDRAWN","DECLINED"]);
      const pending = new Map();
      const fresh = () => ({ directory:[],team:[],items:[],certificates:[],renewals:[],assignments:[],issues:[],enabled:false,
        filter:"attention",focus:"",day:"",kind:"",busy:false,loaded:false,time:null,documents:null,errors:{},notice:"",org:"" });
      let state=fresh(), serial=0;
      function reset(){
        for(const p of pending.values()) window.clearTimeout(p.timer);
        pending.clear();
        state=fresh();
      }
      const today=()=>state.today || new Date().toISOString().slice(0,10);
      const employee=sk=>state.directory.find(p=>p.skId===sk);
      const me=()=>getProfile().skId || getRole().employeeId;
      const fmt=d=>d?new Date(d.slice(0,10)+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}):"";
      const pretty=value=>String(value||"").toLowerCase().replaceAll("_"," ").replace(/^./,s=>s.toUpperCase());
      const btn=(id,html,cls="se-link",attrs="")=>`<button type="button" data-action="ec" data-id="${h(id)}" class="${cls}" ${attrs}>${html}</button>`;
      const route=(id,html,cls="")=>`<button type="button" data-route="${h(id)}" class="${cls}">${html}</button>`;
      const title=(name,right="")=>`<div class="se-between se-top"><h1>${h(name)}</h1>${right}</div>`;
      const box=(body,cls="")=>`<section class="se-panel ${cls}">${body}</section>`;
      const section=(name,right="")=>`<div class="se-between se-section"><h2>${h(name)}</h2>${right}</div>`;
      const message=(s,i="info")=>`<div class="se-focus">${icon(i,17)}<span>${h(s)}</span></div>`;
      const grid=fields=>`<dl class="se-data">${fields.filter(([,v])=>v!==undefined&&v!==null&&v!=="").map(([k,v])=>`<div><dt>${h(k)}</dt><dd>${h(v)}</dd></div>`).join("")}</dl>`;
      const row=content=>`<div class="se-row">${content}</div>`;
      const refresh=()=>btn("refresh",icon("clock",16)+"Refresh");
      const app=id=>roleItems("applicationTiles").find(a=>a.id===id && a.path && isSafeNavigationPath(a.path));
      const granted=(id,label)=>app(id)?btn("app:"+id,h(label),"se-border"):"";
      const face=(p,tone=0)=>`<span class="se-face se-tone${tone%5}">${h((p.name||p.skId||"").split(/\s+/).map(v=>v[0]).join("").slice(0,2).toUpperCase())}</span>`;
      const staff=(p,i=0)=>btn("person:"+p.skId,face(p,i)+`<span><b>${h(p.name||p.skId)}</b><small>${h([p.job,p.base].filter(Boolean).join(" · "))}</small></span>`+icon("arrowRight",15),"se-textline se-person");
      const list=people=>box(people.map(staff).join(""),"se-people");
      const rawTasks=()=>roleItems("toDoTasks").filter(t=>!dismissedTasks.has(t.id)&&!completedTasks.has(t.id));
      const dueCerts=()=>state.certificates.filter(x=>x.expiry && Date.parse(x.expiry)-Date.parse(today())<=30*86400000);
      const attention=()=>state.items.filter(i=>i.attention).sort((a,b)=>(a.due||"9999").localeCompare(b.due||"9999"));
      const team=()=>state.directory.filter(p=>state.team.includes(p.skId));
      const notice=()=>[
        ...(state.notice?[message(state.notice,"check")]:[]),
        ...state.issues.map(s=>message(s,"warning")),
        ...Object.values(state.errors).filter(Boolean).map(s=>message(s,"warning"))
      ].join("");
      function request(op,fields={},form=null){
        if(!portalState.connected)return;
        const write=["CREATE","CHANGE","TIME_OFF"].includes(op);
        if(write && state.busy)return;
        const requestId="ec_"+Date.now()+"_"+(++serial);
        if(!write)for(const [id,p] of pending)if(p.op===op){window.clearTimeout(p.timer);pending.delete(id);}
        if(write){
          state.busy=true;
          if(form)form.querySelectorAll("button[type=submit]").forEach(b=>b.disabled=true);
        }
        state.errors[op]="";
        if(write)state.notice="";
        const timer=window.setTimeout(()=>receive({requestId,error:write?"No confirmation received. Check My Work before retrying.":"The service did not respond. Refresh to try again."}),20000);
        pending.set(requestId,{op,timer,write,form,fields});
        const {employeeKey,assignmentKeys,...payload}=fields;
        post("EC_REQUEST",{op,requestId,...payload});
      }
      function receive(payload){
        const p=pending.get(payload.requestId);
        if(!p||!portalState.connected)return;
        pending.delete(payload.requestId);
        window.clearTimeout(p.timer);
        if(p.write){
          state.busy=false;
          p.form?.querySelectorAll("button[type=submit]").forEach(b=>b.disabled=false);
        }
        const r=payload.result;
        if(payload.error||r?.ok!==true){
          const error=payload.error||"No confirmation received. Refresh the records.";
          if(p.form?.isConnected){
            const alert=p.form.querySelector("[role=alert]");
            if(alert)alert.textContent=error;
          }else state.errors[p.op]=error;
          if(p.op==="WORKSPACE"){
            state={...fresh(),loaded:true,errors:{WORKSPACE:error},busy:state.busy};
          }
          if(p.op==="DOCUMENTS"){
            state.documents=null;
            document.querySelectorAll("[data-doc-status]").forEach(el=>el.textContent=error);
          }
          if(p.op==="TIME")state.time=null;
          renderPortal({background:true});return;
        }
        if(p.op==="WORKSPACE"){
          for(const k of ["directory","team","items","certificates","renewals","assignments","issues"])state[k]=Array.isArray(r[k])?r[k]:[];
          for(const k of ["enabled","manage","admin","read","historyLimited","timeAccess","timeReadOnly"])state[k]=r[k]===true;
          state.today=r.today;state.loaded=true;
          if(!state.timeAccess)state.time=null;
          if(currentView==="time"&&state.timeAccess&&!state.time&&![...pending.values()].some(p=>p.op==="TIME"))request("TIME");
        }else if(p.op==="TIME")state.time=r;
        else if(p.op==="DOCUMENTS"){
          state.documents=r.documents||[];
          document.querySelectorAll("[data-ec-docs]").forEach(select=>{if(!select.value)select.innerHTML=docChoices();});
        }else{
          if(p.form?.isConnected)closeDialog();
          state.notice=p.op==="TIME_OFF"?"Request submitted to MyRoster for operational review.":"Saved · "+pretty(r.state);
          if(p.fields.kind==="ASSIGNMENT"){
            const draft=hrEmployeeDrafts.get(p.fields.employeeKey);
            if(draft)for(const key of p.fields.assignmentKeys||[])delete draft[key];
            $("orgProvisionCard")?.querySelectorAll("[data-sf-dirty]").forEach(el=>delete el.dataset.sfDirty);
            lastPortalMarkup="";
          }
          if(p.op==="TIME_OFF"){state.time=null;setRoute("time");}
          else{
            state.focus=r.id;state.filter="all";
            request("WORKSPACE");
            if(r.state==="APPLIED")post("HR_REFRESH",{});
          }
          if(p.op==="CREATE"&&(!activeDialogId||activeDialogId==="ec-edit"))setRoute("tasks");
        }
        renderPortal({background:!p.write});
      }
      function links(){
        const menu=[["home","Employee Central","home"],["profile","People Profile","profile"],["tasks","My Work","task"],
          ["directory","Company directory","directory"],["org","Org chart","users"]];
        if(state.team.length)menu.push(["team","My Team","users"]);
        if(hasHrAccess()&&portalState.hr.authorized!==false){
          if(canAccessHrModule("workforce"))menu.push(["hr:workforce","Workforce","directory"]);
          if(hasRecruitingAccess())menu.push(["hr:recruiting","Recruiting","task"],["onboarding","Onboarding","document"]);
          if(canAccessHrModule("organization"))menu.push(["hr:organization","Position management","apps"]);
          menu.push(["admin","Admin Center","settings"]);
        }
        if(state.timeAccess)menu.push(["time","Time Management","clock"]);
        if(app("payroll"))menu.push(["app:payroll","Payroll","payroll"]);
        menu.push(["BENEFIT","Benefits","heart"],["GOAL","Goals","star"],["REVIEW","Performance","chart"],["FEEDBACK","Feedback","users"],
          ["LEARNING","Learning","learning"],["DEVELOPMENT","Development","dashboard"]);
        if(app("docunet-viewer"))menu.push(["documents","My Documents","document"]);
        if(state.manage)menu.push(["COMPENSATION","Compensation","money"],["SUCCESSION","Succession","users"],["OFFBOARDING","Offboarding","logout"]);
        if(state.read)menu.push(["analytics","People Analytics","chart"]);
        return menu;
      }
      function shell(){
        if(!portalState.connected)return "";
        const menu=links(), role=getRole();
        const badge=attention().length+rawTasks().length+dueCerts().length;
        const here=currentView==="hr"?"hr:"+currentHrView:currentView;
        const label=menu.find(([k])=>k===here)?.[1] || "Employee Central";
        return `<nav class="ec se-shell" aria-label="SuccessFactors navigation">
          ${route("home","SuccessFactors","se-brand")}
          <details id="ecMenu"><summary><span>${h(label)}</span>${icon("chevronDown",16)}</summary>
            <div class="ec-menu">${menu.map(([k,t,i])=>btn(k,icon(i,17)+h(t),"",k===here?'aria-current="page"':"")).join("")}</div>
          </details>
          <div class="se-search">${icon("search",17)}<input id="globalSearch" type="search" aria-label="Search for actions or people" placeholder="Search for actions or people" autocomplete="off" aria-expanded="false" aria-controls="searchResults"><div id="searchResults"></div></div>
          <button type="button" data-route="tasks" class="se-util" aria-label="My Work (${badge})">${icon("task",20)}${badge?`<b>${badge}</b>`:""}</button>
          <button type="button" data-action="toggle-notifications" class="se-util" aria-label="Notifications" aria-expanded="${notificationsOpen}">${icon("bell",20)}</button>
          <button type="button" data-action="toggle-profile" class="se-my" aria-label="My profile" aria-expanded="${profileOpen}">${face({name:role.userName})}</button>
          ${notificationsOpen?renderNotifications():""}${profileOpen?renderProfileMenu():""}
        </nav>`;
      }
      function search(q){
        const match=s=>String(s||"").toLowerCase().includes(q);
        const options=links().concat([["edit","Edit my profile","settings"],["create:GOAL","Add goal","star"],["create:FEEDBACK","Give feedback","users"]]);
        if(state.timeAccess&&!state.timeReadOnly)options.push(["leave","Request time off","vacation"]);
        return [
          ...options.filter(([,title])=>match(title)).slice(0,4).map(([id,title,i])=>({type:"action",id,title,icon:i,subtitle:"SuccessFactors"})),
          ...state.directory.filter(p=>match([p.name,p.skId,p.job,p.base].join(" "))).slice(0,4).map(p=>({type:"action",id:"person:"+p.skId,title:p.name,subtitle:[p.job,p.base].filter(Boolean).join(" · "),icon:"profile"})),
          ...state.items.filter(w=>match(w.title)).slice(0,3).map(w=>({type:"action",id:"work:"+w.id,title:w.title,subtitle:kindNames[w.kind],icon:"task"}))
        ];
      }
      function home(){
        if(!portalState.connected)return renderConnectionState();
        const role=getRole(),tasks=rawTasks(),items=attention(),reporting=team();
        const fav=roleItems("applicationTiles").filter(a=>a.id!=="hr"&&favoriteApps.has(a.id)&&app(a.id)).slice(0,4);
        const quick=[["edit","Edit profile","profile"],["directory","Find people","search"],["create:GOAL","Add goal","star"],
          ["create:FEEDBACK","Give feedback","users"]];
        if(state.timeAccess&&!state.timeReadOnly)quick.push(["leave","Request time off","calendar"]);
        if(hasRecruitingAccess()&&portalState.hr.authorized!==false)quick.push(["onboarding","New hires","task"]);
        const cards=[
          ...items.map(w=>box(`<div class="se-kicker">${icon("task",16)}${h(kindNames[w.kind])}</div>
            <div class="se-textline">${face({name:w.employee},1)}<span><b>${h(w.title)}</b><small>${h(w.employee)} · ${h(pretty(w.state))}</small></span></div>
            <div class="se-taskfoot"><span class="se-tag ${w.due&&w.due<=today()?"se-urgent":""}">${h(fmt(w.due))}</span>${btn("work:"+w.id,w.kind==="ASSIGNMENT"?"Review change":"View details","se-border")}</div>`,"se-task")),
          ...tasks.map(t=>box(`<div class="se-kicker">${icon("task",16)}Onboarding</div><div class="se-textline"><b>${h(t.title)}</b></div><div class="se-taskfoot"><span class="se-tag">${h(t.due)}</span>${btn("task:"+t.id,t.requiresReview?"Review checks":"Open","se-border")}</div>`,"se-task")),
          ...dueCerts().map(c=>box(`<div class="se-kicker">${icon("learning",16)}Certification</div><div class="se-textline"><b>${h(c.title)}</b></div><div class="se-taskfoot"><span class="se-tag se-urgent">${c.expiry<today()?"Expired":"Expires"} ${h(fmt(c.expiry))}</span>${btn("LEARNING","Open","se-border")}</div>`,"se-task"))
        ];
        return `<main class="ec" id="mainContent">
          <div class="se-banner"><div><h1>${h(greetingForNow())}${role.firstName?", "+h(role.firstName):""}</h1>
            <div class="se-shortcuts">${route("profile","My Profile")}${route("tasks","My Work")}${reporting.length?btn("team","My Team"):btn("org","Org chart")}
              ${fav.map(a=>btn("app:"+a.id,h(a.title))).join("")}${btn("shortcuts",icon("settings",15),"",'aria-label="Edit quick links"')}</div></div>
            ${btn("profile",face({name:role.userName})+`<span><small>My employee file</small><strong>${h(role.title)}</strong><small>${h(role.location)} · ${h(role.employeeId)}</small></span>`+icon("arrowRight",16),"se-feature")}</div>
          <div class="se-tools">${quick.map(([id,t,i])=>btn(id,`<span>${icon(i,22)}</span><span>${t}</span>`,"")).join("")}</div>
          ${notice()}${section("Needs Attention",route("tasks","View all ("+cards.length+") "+icon("arrowRight",16)))}
          ${cards.length?`<div class="se-cards">${cards.slice(0,6).join("")}</div>`:state.enabled?box("You have no outstanding actions."):state.loaded?refresh():message("Loading assigned work…","clock")}
          ${reporting.length?section("My Team",btn("team","All direct reports"))+list(reporting.slice(0,6)):section("People & Organization",route("directory","Employee directory"))}
          ${reporting.length?route("directory","Employee directory","se-link"):""}
          <div class="ec-links">${employeeDocumentLinks()}${granted("payroll","My payslips")}${granted("uniform","Uniform Center")}
          ${hasHrAccess()&&portalState.hr.authorized!==false?btn("admin","Admin Center","se-border"):""}${refresh()}</div>
        </main>`;
      }

      function org(teamOnly=false){
        const focus=employee(state.org)||employee(me());
        const manager=employee(focus?.manager);
        const reports=teamOnly?team():state.directory.filter(p=>p.manager===focus?.skId);
        const company=canAccessHrModule("organization")&&portalState.hr.authorized!==false;
        const jobs=hasRecruitingAccess()?portalState.hr.recruiting?.jobPostings||[]:[];
        const vacancies=jobs.filter(j=>j.active===true&&/^published$/i.test(j.status||j.payload?.status||"PUBLISHED"));
        return title(teamOnly?"My Team":"Organization chart",row((teamOnly?btn("org","Org chart"):btn("center:"+me(),"Center on me"))+refresh()))+
          (teamOnly?"":`<div class="se-org">${manager?staff(manager)+icon("chevronDown",17):""}${focus?staff(focus,2):""}</div>`)+
          section("Direct reports ("+reports.length+")",route("directory","Company directory"))+
          (reports.length?list(reports):message(state.loaded?"No direct reports on file.":"Loading reporting lines…"))+
          (teamOnly?section("Team actions")+row(["GOAL","REVIEW","LEARNING","DEVELOPMENT"].map(k=>btn("create:"+k,"Assign "+kindNames[k].toLowerCase(),"se-border")).join(""))+
          section("Renewals due within 30 days")+certList(upcoming().filter(r=>state.team.includes(r.skId)))+
          section("Team activity")+queueRows(state.items.filter(w=>state.team.includes(w.skId)&&["GOAL","REVIEW","LEARNING","DEVELOPMENT"].includes(w.kind))):"")+
          (company&&!teamOnly?section("Positions",btn("hr:organization","Position catalog"))+
            box(`<div class="ec-line">${h(state.directory.length)} active employees · ${h(orgCatalog().roles.length)} job roles</div>`+
            (hasRecruitingAccess()?`<h3>Open requisitions</h3>${vacancies.map(j=>btn("posting:"+recruitingJobId(j),h([j.title,j.location].filter(Boolean).join(" · ")),"se-border")).join("")||"No active openings loaded."}`:""),"se-stack"):"");
      }
      function profilePreview(sk){
        const p=employee(sk);
        if(!p)return;
        const manager=employee(p.manager);
        const hr=canAccessHrModule("employee")&&portalState.hr.authorized!==false&&portalState.hr.staff.find(a=>a.skId===sk);
        openDialog({id:"ec-preview",title:p.name,subtitle:[p.job,p.base].filter(Boolean).join(" · "),
          body:`<div class="ec se-stack"><h3>Spotlight</h3>${grid([["Department",p.department],["Staff ID",p.skId],["Manager",manager?.name],["Direct reports",state.directory.filter(q=>q.manager===sk).length]])}
            ${row(btn("center:"+sk,"Reporting line","se-border")+(sk!==me()?btn("feedback:"+sk,"Give feedback","se-border"):"")+
            (sk===me()?btn("profile","Full profile","se-action"):hr?btn("employee:"+sk,"Employee file","se-action"):""))}</div>`});
      }
      function history(record=null){
        const sk=record?.skId||me();
        const day=state.day||today();
        const past=record?(portalState.hr.organization||[]).filter(a=>a.agentUserId===hrRecordId(record)).map(a=>({
          job_code:a.jobCode,base_code:a.baseCode,effective_from:a.effectiveFrom,effective_to:a.effectiveTo,manager_agent_id:a.managerAgentId,active:a.active
        })):state.assignments;
        const changes=state.items.filter(w=>w.kind==="ASSIGNMENT"&&w.skId===sk&&!finish.has(w.state));
        const scheduled=changes.find(w=>w.state==="SCHEDULED"&&w.due<=day);
        const actual=past.filter(a=>a.effective_from<=day&&(!a.effective_to||a.effective_to>=day)&&(a.active||a.effective_to))
          .sort((a,b)=>b.effective_from.localeCompare(a.effective_from)||Number(b.active)-Number(a.active))[0];
        const plan=scheduled?.details?.plan;
        const value=plan?[plan.jobTitle,plan.baseName,plan.managerName]:actual?[actual.job_code,actual.base_code,actual.manager_agent_id]:null;
        return `<div class="ec se-stack">${box(`<div class="se-between"><h3>Job information</h3><label class="se-field">View as of<input id="ecDate" type="date" value="${h(day)}"></label></div>
          ${value?grid([["Position",value[0]],["Base",value[1]],["Manager",value[2]],["Source",plan?"Scheduled projection":"Employment record"]]):message("No assignment on file for this date.")}
          ${changes.map(w=>btn("work:"+w.id,h(w.title+" · "+pretty(w.state)+" · "+fmt(w.due)),"se-border")).join("")}
          <details><summary>Employment history (${past.length})</summary>${past.map(a=>`<p class="ec-line">${h([fmt(a.effective_from),a.job_code,a.base_code,a.effective_to?"Until "+fmt(a.effective_to):a.active?"Current":"Closed"].filter(Boolean).join(" · "))}</p>`).join("")}</details>`,"se-stack")}</div>`;
      }
      function queueRows(items){
        return items.length?box(items.map(w=>btn("work:"+w.id,icon(w.attention?"clock":"document",18)+`<span><b>${h(w.title)}</b><small>${h([w.employee,kindNames[w.kind],pretty(w.state),fmt(w.due)].filter(Boolean).join(" · "))}</small></span>`+icon("arrowRight",16),"",'aria-current="'+(state.focus===w.id)+'"')).join(""),"se-list"):
          message(state.enabled?"No matching records.":state.loaded?"This list is unavailable.":"Loading records…");
      }
      function detail(w){
        const d=w.details||{},p=d.plan;
        const delta=p?`<div class="se-changes"><span>Field</span><span>Current</span><span>Proposed</span>
          ${[["Position","jobTitle"],["Base","baseCode"],["Manager","managerName"],["Access","accessRole"]].map(([key,id])=>`<span>${key}</span><span>${h(p.before?.[id]||"—")}</span><span>${h(p[id]||"—")}</span>`).join("")}</div>`:"";
        const info=w.state==="SCHEDULED"?"Scheduled for "+fmt(w.due)+". The current assignment stays in effect until activation is confirmed.":
          w.state==="APPROVED"?"Approved for follow-up. Record fulfillment only after the responsible system confirms it.":
          w.state==="BLOCKED"?"Activation needs review. Check the assignment, access and reporting line before retrying.":"";
        const choices=w.actions.map((a,i)=>btn("decision:"+a,labels[a],i===0&&a!=="WITHDRAW"?"se-action":"se-border")).join("");
        const acts=w.history.map(e=>`<li><b>${h(labels[e.action]||pretty(e.action))}</b> · ${h(e.by)} · ${h(fmt(e.at))}
          ${e.reviewer?" · "+h(e.reviewer):""}${e.progress!=null?" · "+h(e.progress)+"%":""}
          ${e.note?`<p>${h(e.note)}</p>`:""}${e.reference?`<p>DocuNet · ${h(e.reference.code)} · ${h(e.reference.revision)}</p>`:""}</li>`).join("");
        return box(`<div class="se-between"><h2>${h(w.title)}</h2>${btn("back","All requests")}</div>
          ${grid([["Employee",w.employee],["Status",pretty(w.state)],["Reviewer",w.reviewer|| (d.escalated?"Escalated to HR":"")],[p?"Effective date":"Date",fmt(w.due)],["Staff ID",w.skId],["Type",d.type],["Amount",d.amount?d.currency+" "+d.amount:""],["Readiness",d.readiness],["Target role",d.targetRole],["Course",d.course],["Review cycle",d.cycle],["Progress",d.progress!=null?d.progress+"%":""]])}
          <p>${h(d.description)}</p>${delta}${info?message(info):""}
          ${p&&employee(w.skId)?btn(w.own?"history":"person:"+w.skId,"View employee profile","se-link"):""}
          ${w.kind==="COMPENSATION"?granted("payroll","Open Payroll"):""}
          ${w.kind==="OFFBOARDING"&&state.manage?btn("employee:"+w.skId,"Open employee file","se-border"):""}
          <details open><summary>Activity (${w.history.length})</summary><ol class="ec-log">${acts}</ol></details>
          <div class="se-actions">${choices}</div>`,"se-stack");
      }
      function filteredItems(){
        return state.items.filter(w=>({attention:w.attention,mine:w.createdByMe,open:!finish.has(w.state),closed:finish.has(w.state),all:true})[state.filter]);
      }
      function queue(){
        const filters=[["attention","Needs attention"],["mine","My requests"],["open","In progress"],["closed","History"],["all","All"]];
        const items=filteredItems();
        const selected=state.items.find(w=>w.id===state.focus);
        return title("My Work",row(refresh()+btn("export","Export list")))+
          `<div class="se-tabrow">${filters.map(([k,t])=>btn("filter:"+k,t,"",'aria-current="'+(state.filter===k)+'"')).join("")}</div>
          ${state.historyLimited?message("History includes the latest 300 closed records in your scope."):""}
          <div class="${selected?"se-cols":""}"><div class="${selected?"se-detailnav":""}">${queueRows(items)}</div>${selected?detail(selected):""}</div>`+
          (dueCerts().length?section("Certifications",btn("LEARNING","Review certificates"))+certList(dueCerts()):"");
      }
      function upcoming(){return state.renewals.filter(c=>c.expiry && Date.parse(c.expiry)-Date.parse(today())<=30*86400000);}
      function certList(certs){
        return certs.length?box(certs.map(c=>`<div class="ec-line"><b>${h([c.employee,c.title].filter(Boolean).join(" · "))}</b> · ${h(c.status)} ${c.expiry?"· "+(c.expiry<today()?"Expired ":"Expires ")+h(fmt(c.expiry)):""}</div>`).join("")):message("No certifications returned.");
      }
      function baseStats(){
        const byBase=new Map();
        for(const p of state.directory){
          const k=p.base||"Unassigned";
          if(!byBase.has(k))byBase.set(k,{people:0,open:0,missing:0});
          const b=byBase.get(k);
          b.people++;
          if(!p.manager)b.missing++;
          b.open+=state.items.filter(w=>w.skId===p.skId&&!finish.has(w.state)).length;
        }
        return byBase;
      }
      function analytics(){
        const byBase=baseStats();
        return title("People Analytics",row(refresh()+btn("exportBases","Export by base")))+
          message("Active staff by base. Open work reflects the records you can access.")+
          box([...byBase].sort(([a],[b])=>a.localeCompare(b)).map(([base,b])=>`<details class="ec-line"><summary>${h(base)} · ${b.people} employees · ${b.open} open items · ${b.missing} without a manager</summary>${list(state.directory.filter(p=>(p.base||"Unassigned")===base))}</details>`).join("")||"No staff returned.");
      }
      function render(view){
        let content="";
        if(view==="tasks")content=queue();
        else if(view==="team"&&state.team.length)content=org(true);
        else if(view==="org")content=org();
        else if(view==="admin"&&hasHrAccess()&&portalState.hr.authorized!==false){
          content=title("Admin Center",refresh())+section("HR tools")+box(allowedHrModules().map(([id,label,i])=>btn("hr:"+id,icon(i,17)+h(label),"")).join(""),"se-list")+
            section("Workflows and reporting")+row(links().filter(([k])=>["tasks","analytics","SUCCESSION","COMPENSATION","OFFBOARDING"].includes(k)).map(([k,t])=>btn(k,t,"se-border")).join(""))+
            section("Authorized applications")+row(["document-control","docunet-admin","policies","automation-control","payroll"].filter(app).map(id=>granted(id,app(id).title)).join(""));
        }else if(view==="analytics"&&state.read)content=analytics();
        else if(view==="time"&&state.timeAccess){
          const t=state.time;
          content=title("Time Management",refresh())+(t?`${box(grid([["Hours in the last 30 days",t.hoursLast30Days],...t.timeOffBalances.map(b=>[b.type+" "+b.year,b.balanceHours+" "+b.unit])])+(t.readOnly?"":btn("leave","Request time off","se-action")),"se-stack")}
            ${section("MyRoster requests")}${box(t.requests.map(r=>`<p class="ec-line">${h(r.summary)} · ${h(r.status)}</p>`).join("")||"No requests returned.")}`:state.errors.TIME?"":message("Loading MyRoster…"));
        }else if(view==="documents"){
          content=title("My Documents",refresh())+row(employeeDocumentLinks())+(state.documents?box(state.documents.map(d=>`<p class="ec-line"><b>${h(d.title)}</b> · ${h(d.revision)} · ${d.acknowledgedAt?"Acknowledged":d.requiresAcknowledgement?"Acknowledgment required":"Published"}</p>`).join("")||"No documents returned."):state.errors.DOCUMENTS?"":message("Loading DocuNet…"));
        }else if(kindNames[view]&&links().some(([k])=>k===view)){
          const items=state.items.filter(w=>w.kind===view);
          const add=({GOAL:"Add goal",LEARNING:"Assign learning",REVIEW:"Start review",FEEDBACK:"Give feedback",BENEFIT:"Request benefit",SUCCESSION:"Nominate successor",COMPENSATION:"Propose change",DEVELOPMENT:"Add development plan",OFFBOARDING:"Plan offboarding"})[view];
          content=title(kindNames[view],row(refresh()+(state.enabled&&add?btn("create:"+view,add,"se-action"):"")))+queueRows(items);
          if(view==="LEARNING")content+=section("Certifications and renewals")+certList(state.certificates);
          if(view==="BENEFIT")content+=section("Entitlements")+row(granted("uniform","Uniform allowance")+granted("payroll","Pay & Time")+employeeDocumentLinks());
          if(view==="COMPENSATION")content+=message("Approval records the proposal. Pay changes must be completed in Payroll.")+granted("payroll","Open Payroll");
          if(view==="REVIEW")content+=row(btn("FEEDBACK","Feedback","se-border")+btn("GOAL","Goals","se-border"));
        }else return home();
        return `<main class="ec se-stack" id="mainContent">${notice()}${content}</main>`;
      }

      function spotlight(){
        const p=employee(me()), manager=employee(p?.manager);
        return `<div class="ec se-stack">${box(grid([["Staff ID",me()],["Position",p?.job||getRole().title],["Department",p?.department],
          ["Base",p?.base||getRole().location],["Manager",manager?.name],["Direct reports",state.directory.filter(x=>x.manager===me()).length]])+
          row(btn("history","Job information","se-border")+btn("center:"+me(),"Org chart","se-border")+btn("GOAL","Goals","se-border")+
          btn("LEARNING","Learning","se-border")+granted("payroll","Pay & Time")+employeeDocumentLinks()),"se-stack")}
          ${section("Recent activity",btn("tasks","My Work"))}${queueRows(state.items.filter(w=>w.own).slice(0,4))}</div>`;
      }
      const input=(label,key,type="text",attrs="")=>`<label class="se-field">${h(label)}<input required name="${key}" type="${type}" ${attrs}></label>`;
      const notes=(label,key,required=true)=>`<label class="se-field">${h(label)}<textarea rows="3" name="${key}" maxlength="1000" ${required?"required":""}></textarea></label>`;
      const option=(key,value,selected=false)=>`<option value="${h(key)}" ${selected?"selected":""}>${h(value)}</option>`;
      const select=(label,key,values,required=true)=>`<label class="se-field">${h(label)}<select name="${key}" ${required?"required":""}>${values}</select></label>`;
      const choices=values=>values.map(v=>option(v,v)).join("");
      const personOptions=(people,selected)=>people.map(p=>option(p.skId,p.name+" · "+p.skId,p.skId===selected)).join("");
      const reviewer=(required=false,exclude="")=>select(required?"Delegate to an HR reviewer":"HR reviewer (optional)","reviewer",
        option("",required?"Select a reviewer":"HR approval queue")+personOptions(state.directory.filter(p=>p.skId!==me()&&p.skId!==exclude)),required);
      const docChoices=()=>option("","No document")+(state.documents||[]).map(d=>option(d.revisionId,d.title+" · "+d.revision)).join("");
      function editor(title,fields,submitLabel,op,params={},attach=true){
        const docs=attach&&app("docunet-viewer");
        openDialog({id:"ec-edit",title,body:`<div class="ec"><form id="ecForm" class="se-stack">${fields}
          ${docs?`<label class="se-field">DocuNet reference (optional)<select name="revisionId" data-ec-docs>${docChoices()}</select><small data-doc-status></small></label>`:""}
          <div role="alert"></div><div class="se-actions"><button type="button" class="se-border" data-action="close-dialog">Cancel</button>
          <button type="submit" class="se-action">${h(submitLabel)}</button></div></form></div>`});
        const form=$("ecForm");
        form.ec={op,params};
        if(docs)request("DOCUMENTS");
      }
      function submit(form){
        const {op,params}=form.ec;
        if(state.busy)return;
        form.querySelector("[role=alert]").textContent="";
        if(op==="FAVORITES"){
          const ids=new FormData(form).getAll("favorite");
          requestPortalMutation("INTRANET_FAVORITES_UPDATE",{ids});
          closeDialog();renderPortal();return;
        }
        request(op,{...serializeForm(form),...params},form);
      }
      function unavailable(){
        showToast("Workflows unavailable",state.errors.WORKSPACE||state.issues[0]||"Refresh My Work to load your current access.","warning");
      }
      function create(kind,selected=""){
        if(!state.enabled)return unavailable();
        if(!links().some(([id])=>id===kind))return;
        const peers=kind==="FEEDBACK", others=peers||["COMPENSATION","OFFBOARDING"].includes(kind);
        const people=state.directory.filter(p=>p.skId===me()?!others:peers||state.manage||state.team.includes(p.skId)&&kind!=="BENEFIT");
        const approval=["BENEFIT","COMPENSATION","OFFBOARDING"].includes(kind);
        let fields=select(peers?"Recipient":"Employee","skId",option("","Select a person")+personOptions(people,selected||(others?"":me())));
        if(kind==="COMPENSATION")fields+=select("Pay type","type",choices(["Annual salary","Hourly rate","Bonus","Allowance"]))+
          input("Proposed amount","amount","number",'min="0.01" max="999999999.99" step=".01"')+select("Currency","currency",choices(["SEK","USD","NOK","DKK","EUR"]))+
          message("Payroll must confirm the approved amount before it takes effect.");
        if(kind==="SUCCESSION")fields+=select("Target position","roleId",option("","Choose a position")+orgCatalog().roles.filter(r=>r.active!==false).map(r=>option(r.role_id,r.title)).join(""))+
          select("Readiness","readiness",choices(["Ready now","Within 12 months","Longer term"]));
        if(kind==="LEARNING")fields+=input("Course or certification","course","text",'maxlength="100"');
        if(kind==="REVIEW")fields+=input("Review cycle","cycle","text",'maxlength="80"');
        if(kind==="BENEFIT")fields+=input("Benefit or entitlement","type","text",'maxlength="80"');
        fields+=input("Title","title","text",'maxlength="160"')+notes(peers?"Feedback":kind==="GOAL"?"Measure of success":"Details and next steps","description");
        if(!peers)fields+=input(approval?"Effective date":"Due date","due","date",`min="${today()}"`);
        if(approval)fields+=reviewer();
        if(kind==="OFFBOARDING")fields+=message("Approval starts HR follow-up. Archive the staff record separately after completing handover.");
        editor(kindNames[kind],fields,approval?"Submit for approval":peers?"Send feedback":"Create","CREATE",{kind});
      }
      function assignment(){
        if(!state.manage||!state.enabled)return unavailable();
        const record=selectedHrEmployee(), card=$("orgProvisionCard");
        if(!card||!record||hrEmployeeDraftMode)return;
        const fields=[...card.querySelectorAll("[name]")], data=Object.fromEntries(fields.filter(f=>!f.disabled).map(f=>[f.name,f.value]));
        if(!record.skId||!data.roleId||!data.baseCode||!data.effectiveFrom||data.effectiveFrom<today())
          return showToast("Job change","Choose a position, base and effective date from today forward.","warning");
        if(record.skId===me())return showToast("Independent review","Another HR employee must submit your job change.","warning");
        const target=orgCatalog().roles.find(r=>r.role_id===data.roleId);
        editor("Submit job change",grid([["Employee",recordName(record)],["Position",target?.title],["Base",data.baseCode],["Manager",data.managerName||"Resolve by reporting role"],["Effective date",fmt(data.effectiveFrom)]])+
          message("Only the proposed assignment is submitted. Save any other employee edits separately.")+
          notes("Reason for change","description")+reviewer(false,record.skId),"Submit for approval","CREATE",{
            kind:"ASSIGNMENT",skId:record.skId,title:"Job change · "+(target?.title||data.roleId),due:data.effectiveFrom,
            roleId:data.roleId,baseCode:data.baseCode,managerId:data.managerAgentUserId||null,
            employeeKey:hrRecordId(record),assignmentKeys:fields.map(f=>f.name)
          });
      }
      function decision(action){
        const w=state.items.find(i=>i.id===state.focus);
        if(!w?.actions.includes(action))return;
        const required=["COMMENT","SEND_BACK","DECLINE","RETURN","SUBMIT","VERIFY","ESCALATE","CONFIRM","RESUBMIT"].includes(action);
        let fields=grid([["Request",w.title],["Employee",w.employee],["Date",fmt(w.due)]]);
        if(action==="DELEGATE")fields+=reviewer(true,w.skId);
        if(action==="UPDATE")fields+=input("Progress (%)","progress","number",`step="1" min="0" max="100" value="${h(w.details.progress||0)}"`);
        if(action!=="APPLY")fields+=notes(action==="RESUBMIT"?"Revised justification":action==="CONFIRM"?"Fulfillment evidence":"Comment"+(required?"":" (optional)"),"note",required);
        if(action==="APPROVE"&&w.kind==="ASSIGNMENT")fields+=message("Approval schedules this assignment for activation on or after the effective date.");
        editor(labels[action],fields,labels[action],"CHANGE",{id:w.id,revision:w.revision,action},action!=="APPLY");
      }
      function shortcuts(){
        const available=roleItems("applicationTiles").filter(a=>a.id!=="hr"&&app(a.id));
        if(!available.length)return showToast("Quick links","No other authorized applications are available.");
        editor("Edit quick links",`<p>The first four selected applications appear on your home page.</p>${available.map(a=>
          `<label class="ec-choice"><input type="checkbox" name="favorite" value="${h(a.id)}" ${favoriteApps.has(a.id)?"checked":""}>${h(a.title)}</label>`).join("")}`,
          "Save links","FAVORITES",{},false);
      }
      function refreshView(){
        state.notice="";
        request("WORKSPACE");
        if(currentView==="time")request("TIME");
        if(currentView==="documents")request("DOCUMENTS");
      }
      function handle(id){
        const [key,arg]=id.split(":");
        if(["ec-preview","colleague-detail"].includes(activeDialogId))closeDialog();
        closeShellPopovers();
        if(key==="refresh")return refreshView();
        if(key==="shortcuts")return shortcuts();
        if(key==="person")return profilePreview(arg);
        if(key==="center"){state.org=arg;return setRoute("org");}
        if(key==="history"){currentProfileTab="employment";return setRoute("profile");}
        if(key==="edit")return openProfileEditor();
        if(key==="create")return create(arg);
        if(key==="feedback")return create("FEEDBACK",arg);
        if(key==="assignment")return assignment();
        if(key==="decision")return decision(arg);
        if(key==="tasks"){state.focus="";state.filter="attention";}
        if(key==="work"){state.focus=arg;state.filter="all";return setRoute("tasks");}
        if(key==="back"||key==="filter"){state.focus="";if(arg)state.filter=arg;return renderPortal();}
        if(key==="task")return openTaskDialog(arg);
        if(key==="app"&&app(arg))return openApp(arg);
        if(key==="hr"&&canAccessHrModule(arg)){currentHrView=arg;setRoute("hr");return refreshHrData();}
        if(key==="employee"&&canAccessHrModule("employee")){
          const target=portalState.hr.staff.find(r=>r.skId===arg);
          if(!target)return showToast("Employee file","Refresh Workforce to load this employee.","warning");
          hrSelectedEmployeeId=hrRecordId(target);hrEmployeeDraftMode=false;currentHrView="employee";currentHrEmployeeTab="employment";
          return setRoute("hr");
        }
        if(["onboarding","gate","posting"].includes(key)){
          if(!hasRecruitingAccess()||!canAccessHrModule("recruiting"))return showToast("Onboarding","Your onboarding reviewer must complete these checks.","warning");
          if(key==="posting"){hrSelectedJobId=arg;currentRecruitingView="posting";}
          else{
            if(key==="gate"){
              const task=roleItems("toDoTasks").find(t=>t.id===arg);
              if(!task?.candidateId)return showToast("Onboarding","Ask HR to check the candidate link.","warning");
              hrSelectedCandidateId=task.candidateId;
            }
            currentRecruitingView="onboarding";
          }
          currentHrView="recruiting";setRoute("hr");post("CAREERS_REFRESH");return;
        }
        if(key==="leave"&&state.timeAccess&&!state.timeReadOnly){
          return editor("Request time off",input("First day","startDate","date")+input("Last day","endDate","date")+
            notes("Notes for MyRoster","notes",false),"Submit to MyRoster","TIME_OFF",{},false);
        }
        if(key==="export"||key==="exportBases"&&state.read){
          const rows=key==="export"?[["Work","Employee","Type","Status","Date"],...filteredItems().map(w=>[w.title,w.skId,kindNames[w.kind],w.state,w.due])]:
            [["Base","Active employees","Without manager","Open work"],...[...baseStats()].map(([b,s])=>[b,s.people,s.missing,s.open])];
          return downloadCsv(key==="export"?"my-work.csv":"people-by-base.csv",rows.map(r=>r.map(v=>/^\s*[=@+\-]/.test(String(v))?"'"+v:v)));
        }
        if(links().some(([k])=>k===key))setRoute(key);
      }
      function entered(view){
        if(view==="time"&&!state.time)request("TIME");
        if(view==="documents"&&!state.documents)request("DOCUMENTS");
      }
      function dateChange(value){state.day=value;renderPortal();}
      function reports(original){
        const grouped=kind=>state.items.filter(w=>w.kind===kind).map(w=>({employee:w.employee,title:w.title,status:pretty(w.state),due:w.due,progress:w.details?.progress}));
        return {...original,qualifications:[...original.qualifications,...state.renewals],expiries:[...original.expiries,...upcoming()],goals:[...original.goals,...grouped("GOAL")],training:[...original.training,...grouped("LEARNING")]};
      }
      return {personLink:sk=>employee(sk)?btn("person:"+sk,"Spotlight & reporting line","secondary-button"):"",reports,reset,request,receive,shell,home,search,render,handle,submit,history,links,spotlight,dateChange,entered};
    })();


    function renderShell() {
      return EC.shell();
    }

    function renderNotifications() {
      const items = roleItems("notifications");
      return `
        <section class="shell-popover" aria-label="Notifications">
          <div class="popover-head">
            <h3>Notifications</h3>
            <button class="text-button" type="button" data-action="mark-all-read">Mark all as read</button>
          </div>
          <div class="notification-list">
            ${items.length ? items.map(item => `
              <article class="notification-item ${readNotifications.has(item.id) ? "" : "unread"}">
                <span class="notification-icon">${icon(item.icon, 18)}</span>
                <div class="notification-copy">
                  <strong>${escapeHtml(item.title)}</strong>
                  <p>${escapeHtml(item.body)}</p>
                </div>
                <span class="notification-time">${escapeHtml(item.time)}</span>
              </article>
            `).join("") : '<div class="search-empty">You have no new notifications.</div>'}
          </div>
        </section>
      `;
    }

    function renderProfileMenu() {
      const role = getRole();
      return `
        <section class="shell-popover profile-popover" aria-label="User profile menu">
          <div class="profile-card">
            <span class="avatar">${role.photoUrl ? `<img src="${escapeHtml(role.photoUrl)}" alt="">` : escapeHtml(role.initials)}</span>
            <div>
              <h3>${escapeHtml(role.userName)}</h3>
              <p>${escapeHtml(role.title)}</p>
              <p>${escapeHtml(role.employeeId)}</p>
            </div>
          </div>
          <button class="profile-menu-button" type="button" data-action="profile-detail">${icon("profile", 18)} My Employee Profile</button>
          <button class="profile-menu-button" type="button" data-action="profile-settings">${icon("settings", 18)} Settings & Preferences</button>
          <button class="profile-menu-button" type="button" data-action="show-rbac">${icon("lock", 18)} View My Permissions</button>
          <button class="profile-menu-button" type="button" data-action="sign-out">${icon("logout", 18)} Sign Out</button>
        </section>
      `;
    }

    function renderConnectionState() {
      const failed = portalState.status === "error";
      const delayed = portalState.status === "timeout";
      return `
        <main class="page" id="mainContent">
          <div class="page-header">
            <div class="page-header-copy">
              <p class="eyebrow">${icon(failed || delayed ? "warning" : "lock", 14)} Secure Employee Portal</p>
              <h1 class="page-title">${failed ? "Employee portal unavailable" : delayed ? "Taking longer than expected" : "Connecting to RIAINTRA"}</h1>
              <p class="page-subtitle">${failed ? escapeHtml(portalState.error || "The workspace could not be loaded.") : delayed ? "Your workspace has not responded yet. Check your connection and try again." : "Loading your workspace and employee information."}</p>
            </div>
            <div class="page-actions">
              <span class="role-pill">${icon(failed || delayed ? "warning" : "clock", 14)} ${failed ? "Unable to load" : delayed ? "Still waiting" : "Connecting"}</span>
            </div>
          </div>

          <div class="empty-card">
            <span class="empty-icon">${icon(failed || delayed ? "warning" : "shield", 24)}</span>
            <strong>${failed ? "Your workspace could not be loaded" : delayed ? "No response received yet" : "No local or sample data is stored in this portal"}</strong>
            <span>${failed ? "Try again. If your session has ended, sign in again." : delayed ? "You can request the workspace again below." : "Your workspace will appear when your information is ready."}</span>
            <button class="primary-button" type="button" data-action="request-bootstrap">${icon("clock", 16)} Request data again</button>
          </div>

          
        </main>
      `;
    }

    function greetingForNow() {
      const hour = new Date().getHours();
      if (hour < 12) return "Good morning";
      if (hour < 17) return "Good afternoon";
      return "Good evening";
    }

    function orgContextPills(ctx) {
      return [
        ctx.roleId && `${ctx.roleId} · ${ctx.jobTitle}`,
        ctx.departmentCode && `${ctx.departmentCode} · ${ctx.departmentName}`,
        ctx.baseCode && `${ctx.baseCode} · ${ctx.baseName}`,
        ctx.accessRole && `${ctx.accessRole} access`
      ].filter(Boolean);
    }

    function renderFocusPanel(tasks, notifications) {
      const focus = [
        ...tasks.slice(0,4).map(item => ({kind:"task", id:item.id, title:item.title, meta:[item.category,item.due].filter(Boolean).join(" · "), icon:item.icon||"task", action:"open-task"})),
        ...notifications.slice(0,2).map(item => ({kind:"notification", id:item.id, title:item.title, meta:item.body||item.time, icon:item.icon||"bell", action:"toggle-notifications"}))
      ].slice(0,5);
      return `
        <section class="intranet-panel">
          <div class="intranet-panel-head"><div><h2>Your day</h2><p>Tasks, approvals and notices that need your attention.</p></div><button class="text-button" type="button" data-route="tasks">My Work ${icon("arrowRight",13)}</button></div>
          <div class="intranet-panel-body">
            ${focus.length ? `<div class="focus-list">${focus.map(item=>`
              <button class="focus-item" type="button" data-action="${item.action}" data-id="${escapeHtml(item.id||"")}">
                <span class="focus-icon">${icon(item.icon,16)}</span>
                <span class="focus-copy"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.meta||"")}</span></span>
                ${icon("arrowRight",14)}
              </button>`).join("")}</div>` : `<div class="empty-card" style="min-height:145px;border:0"><span class="empty-icon">${icon("check",22)}</span><strong>You're all caught up</strong><span>No open work or priority notices are waiting for you.</span></div>`}
          </div>
        </section>`;
    }

    function renderContextCards(ctx) {
      const dept = ctx.departmentMeta;
      const base = ctx.baseMeta;
      return `<div class="context-grid">
        <article class="context-card">
          <div class="context-card-head"><span class="context-card-icon">${icon("users",20)}</span><div><h3>${escapeHtml(ctx.departmentName||"Your department")}</h3><p>${escapeHtml(ctx.division||"SKANDI organization")}</p></div></div>
          <div class="context-facts">
            <div class="context-fact"><span>Department</span><strong>${escapeHtml(ctx.departmentId||ctx.departmentCode||"—")}</strong></div>
            <div class="context-fact"><span>Executive owner</span><strong>${escapeHtml(dept?.executiveOwner||"—")}</strong></div>
            <div class="context-fact"><span>Manager</span><strong>${escapeHtml(ctx.managerName||"—")}</strong></div>
          </div>
        </article>
        <article class="context-card">
          <div class="context-card-head"><span class="context-card-icon">${icon("home",20)}</span><div><h3>${escapeHtml(ctx.baseName||"Your work location")}</h3><p>${escapeHtml(base?.type||"Assigned base / market")}</p></div></div>
          <div class="context-facts">
            <div class="context-fact"><span>Base / market</span><strong>${escapeHtml(ctx.baseCode||"—")}</strong></div>
            <div class="context-fact"><span>Airport / destination</span><strong>${escapeHtml([base?.iata,ctx.destinationCode].filter(Boolean).join(" · ")||"—")}</strong></div>
            <div class="context-fact"><span>Timezone</span><strong>${escapeHtml(base?.timezone||"—")}</strong></div>
          </div>
        </article>
      </div>`;
    }

    function renderMiniNews(items) {
      if (!items.length) return `<div class="empty-card"><span class="empty-icon">${icon("news",22)}</span><strong>No additional announcements</strong><span>There are no other company, department or local updates for your current scope.</span></div>`;
      return `<div class="mini-news-grid">${items.map(item=>`
        <button class="mini-news-card" type="button" data-action="open-news" data-id="${escapeHtml(item.id)}">
          <span class="mini-news-scope">${icon("news",11)} ${escapeHtml(newsAudienceLabel(item))}</span>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.summary)}</p>
          <span class="mini-news-meta">${escapeHtml([item.date,item.category].filter(Boolean).join(" · "))}</span>
        </button>`).join("")}</div>`;
    }

    function sameTeamColleagues(ctx) {
      return portalState.colleagues
        .filter(person => {
          const deptMatch = ctx.departmentId && String(person.departmentId||"").toUpperCase() === ctx.departmentId;
          const deptNameMatch = ctx.departmentName && String(person.department||"").toLowerCase() === ctx.departmentName.toLowerCase();
          const baseMatch = ctx.baseCode && String(person.baseCode||"").toUpperCase() === ctx.baseCode;
          const stationMatch = ctx.baseName && String(person.station||"").toLowerCase() === ctx.baseName.toLowerCase();
          return deptMatch || deptNameMatch || baseMatch || stationMatch;
        })
        .slice(0,4);
    }

    function renderTeamStrip(ctx) {
      const people = sameTeamColleagues(ctx);
      if (!portalState.colleaguesLoaded) return `<div class="empty-card" style="min-height:150px"><span class="empty-icon">${icon("directory",22)}</span><strong>Find your colleagues</strong><span>Load the employee directory to see teammates from ${escapeHtml(ctx.departmentCode||ctx.baseCode||"your organization")}.</span><button class="primary-button" type="button" data-action="refresh-directory">${icon("directory",15)} Load directory</button>${portalState.directoryError ? `<span class="sf-inline-error" role="alert">${escapeHtml(portalState.directoryError)}</span>` : ""}</div>`;
      if (!people.length) return `<div class="empty-card" style="min-height:150px"><span class="empty-icon">${icon("users",22)}</span><strong>Your organization is connected</strong><span>No colleagues matched your department or work location.</span></div>`;
      return `<div class="team-strip">${people.map(person=>`<button class="team-person" type="button" data-action="open-colleague" data-id="${escapeHtml(String(person.skId||person.corporateEmailAddress||person.displayName))}"><span class="avatar">${escapeHtml(recordInitials(person))}</span><strong>${escapeHtml(recordName(person))}</strong><span>${escapeHtml(person.jobTitle||person.department||"")}</span><span>${escapeHtml(person.station||"")}</span></button>`).join("")}</div>`;
    }

    function employeeDocumentLinks() {
      const entries = [
        ["docunet-viewer","Handbooks and forms",""],
        ["document-control","Agreement templates","?collection=agreements"]
      ];
      return entries.map(([id,title,query])=>{
        const app=portalState.apps?.find(a=>a.id===id);
        if(!app?.path?.startsWith("/riaintra/")||!isSafeNavigationPath(app.path))return "";
        return `<button class="secondary-button" type="button" data-action="navigate-parent" data-path="${escapeHtml(app.path+query)}">${title}</button>`;
      }).join("");
    }

    function renderHome() {
      return EC.home();
    }

    function renderHero() {
      const news = roleItems("newsItems");
      if (!news.length) return "";
      currentNewsIndex = ((currentNewsIndex % news.length) + news.length) % news.length;
      const item = news[currentNewsIndex];
      return `
        <section class="hero-card ${item.theme} ${item.imageUrl ? "has-image" : ""}" aria-roledescription="carousel" aria-label="Company news" aria-live="polite">
          ${item.imageUrl ? `<div class="news-hero-image" style="background-image:url('${escapeHtml(item.imageUrl)}')"></div>` : ""}
          <div class="hero-copy">
            <span class="hero-label">${icon("megaphone",14)} ${escapeHtml(newsAudienceLabel(item))}${item.eyebrow ? " · " + escapeHtml(item.eyebrow) : ""}</span>
            <h2>${escapeHtml(item.title)}</h2>
            <p>${escapeHtml(item.summary)}</p>
            <div class="hero-meta">
              ${item.date ? `<span>${icon("calendar",14)} ${escapeHtml(item.date)}</span>` : ""}
              ${item.category ? `<span>${icon("news",14)} ${escapeHtml(item.category)}</span>` : ""}
            </div>
            <button class="hero-cta" type="button" data-action="open-news" data-id="${escapeHtml(item.id)}">${escapeHtml(item.cta)} ${icon("arrowRight",16)}</button>
          </div>
          <div class="hero-art" aria-hidden="true"><span class="hero-art-icon">${icon(item.icon,76)}</span></div>
          ${news.length > 1 ? `<div class="hero-controls"><button class="hero-arrow" type="button" data-action="hero-prev" aria-label="Previous announcement">${icon("arrowLeft",16)}</button><div class="hero-dots" role="tablist" aria-label="Choose announcement">${news.map((newsItem,index)=>`<button class="hero-dot ${index===currentNewsIndex?"active":""}" type="button" role="tab" aria-selected="${index===currentNewsIndex}" aria-label="Announcement ${index+1}: ${escapeHtml(newsItem.title)}" data-action="hero-dot" data-index="${index}"></button>`).join("")}</div><button class="hero-arrow" type="button" data-action="hero-next" aria-label="Next announcement">${icon("arrowRight",16)}</button></div>` : ""}
        </section>`;
    }

    function renderTodoCard(task) {
      return `
        <article class="todo-card priority-${task.priority}">
          <div class="todo-top">
            <span class="todo-category">${icon(task.icon, 16)} ${escapeHtml(task.category)}</span>
            ${priorityBadge(task.priority)}
          </div>
          <h3>${escapeHtml(task.title)}</h3>
          <p>${escapeHtml(task.description)}</p>
          <div class="todo-footer">
            <span class="todo-due">${icon("clock", 14)} ${escapeHtml(task.due)}</span>
            <button class="todo-action" type="button" data-action="open-task" data-id="${task.id}">
              ${escapeHtml(task.action)} ${icon("arrowRight", 13)}
            </button>
          </div>
        </article>
      `;
    }

    function renderAppTile(tile) {
      const favorite = favoriteApps.has(tile.id);
      const wordmark = window.__SKANDI_SHELL__?.appWordmark('riaintra', tile.title);
      const appArt = safeImageSource(tile.imageUrl || tile.logoUrl || tile.image || masterConfig?.brand?.assets?.appLogos?.[String(tile.id).toLowerCase()] || "");
      return `
        <article class="app-tile ${tile.wide ? "wide" : ""} ${appArt ? "has-app-art" : ""}" role="button" tabindex="0" data-action="open-app" data-id="${escapeHtml(tile.id)}" style="--tile-color:${escapeHtml(tile.color)};--tile-soft:${escapeHtml(tile.soft)}" aria-label="Open ${escapeHtml(tile.title)}">
          <div class="tile-head">
            ${appArt ? `<span class="sf-app-art"><img src="${escapeHtml(appArt)}" alt="" loading="lazy"></span>` : (wordmark || `<span class="tile-icon">${icon(tile.icon, 24)}</span>`)}
            <button class="favorite-button ${favorite ? "active" : ""}" type="button" data-action="toggle-favorite" data-id="${tile.id}" aria-label="${favorite ? "Remove" : "Add"} ${escapeHtml(tile.title)} ${favorite ? "from" : "to"} favorites" aria-pressed="${favorite}">
              ${icon("star", 17, favorite ? "filled" : "")}
            </button>
          </div>
          <div class="tile-copy">
            <h3>${escapeHtml(tile.title)}</h3>
            <p>${escapeHtml(tile.subtitle)}</p>
          </div>
          <div class="tile-footer">
            ${tile.metric && !/^(live|online|live server|ready|sync)$/i.test(String(tile.metric).trim()) ? `<div class="tile-metric">${escapeHtml(tile.metric)}${tile.metricLabel ? `<small>${escapeHtml(tile.metricLabel)}</small>` : ""}</div>` : ""}
            <span class="tile-open">Open ${icon("arrowRight", 13)}</span>
          </div>
        </article>
      `;
    }

    function renderTasksPage() {
      const allTasks = roleItems("toDoTasks").filter(item => !dismissedTasks.has(item.id));
      let tasks = allTasks;
      if (taskFilter === "open") tasks = allTasks.filter(item => !completedTasks.has(item.id));
      if (taskFilter === "urgent") tasks = allTasks.filter(item => !completedTasks.has(item.id) && item.priority === "high");
      if (taskFilter === "completed") tasks = allTasks.filter(item => completedTasks.has(item.id));

      const open = allTasks.filter(item => !completedTasks.has(item.id)).length;
      const urgent = allTasks.filter(item => !completedTasks.has(item.id) && item.priority === "high").length;
      const completed = allTasks.filter(item => completedTasks.has(item.id)).length;

      if(!allTasks.length)return EC.render("tasks");
      return EC.render("tasks") + `
        <section class="page" aria-label="Employee and onboarding tasks">
          <div class="page-header">
            <h2>Employee and onboarding tasks</h2>
            <button class="secondary-button" type="button" data-action="export-work">${icon("download",16)} Export tasks</button>
          </div>
          <div class="toolbar">
            <div class="filter-chips" role="group" aria-label="Filter work items">
              ${[
                ["open", "Open", open],
                ["urgent", "High priority", urgent],
                ["completed", "Completed", completed],
                ["all", "All", allTasks.length]
              ].map(filter => `
                <button class="filter-chip ${taskFilter === filter[0] ? "active" : ""}" type="button" data-action="task-filter" data-filter="${filter[0]}" aria-pressed="${taskFilter === filter[0]}">
                  ${filter[1]} <span>${filter[2]}</span>
                </button>
              `).join("")}
            </div>
          </div>

          ${tasks.length ? `
            <section class="work-list" aria-label="Work items">
              ${tasks.map(task => renderWorkRow(task)).join("")}
            </section>
          ` : `
            <div class="empty-card">
              <span class="empty-icon">${icon("check", 24)}</span>
              <strong>No items in this view</strong>
              <span>Choose another filter to see more work.</span>
            </div>
          `}

          
        </section>
      `;
    }

    function renderMetricCard(label, value, trend, iconName) {
      return `
        <article class="metric-card">
          <div class="metric-card-top"><span>${escapeHtml(label)}</span>${icon(iconName, 18)}</div>
          <strong>${escapeHtml(value)}</strong>
          <span class="metric-trend">${icon("info", 12)} ${escapeHtml(trend)}</span>
        </article>
      `;
    }

    function renderWorkRow(task) {
      const done = completedTasks.has(task.id);
      return `
        <article class="work-row ${done ? "completed" : ""}">
          <span class="work-icon">${icon(done ? "check" : task.icon, 18)}</span>
          <div class="work-main">
            <strong>${escapeHtml(task.title)}</strong>
            <span>${escapeHtml(task.description)}</span>
          </div>
          <span class="work-meta">${escapeHtml(task.category)}</span>
          <span class="status-cell">${done ? '<span class="status-badge success">Completed</span>' : priorityBadge(task.priority)}</span>
          <div class="work-actions">
            <button class="ghost-button" type="button" data-action="open-task" data-id="${task.id}">${done ? "View" : task.action}</button>
            ${!done && !task.requiresReview ? `<button class="icon-button" type="button" data-action="quick-complete-task" data-id="${task.id}" aria-label="Mark ${escapeHtml(task.title)} complete">${icon("check", 17)}</button>` : ""}
          </div>
        </article>
      `;
    }

    function displayAppGroup(group) {
      return ({ MyProfile: "Employee tools", Communication: "Communication", Operations: "Operations", Administration: "Administration" })[group] || group;
    }

    function renderAppsPage() {
      const allApps = roleItems("applicationTiles");
      const groups = ["All", ...new Set(allApps.map(item => item.group || "Other"))];
      const apps = appGroupFilter === "All" ? allApps : allApps.filter(item => (item.group || "Other") === appGroupFilter);

      return `
        <main class="page" id="mainContent">
          <div class="page-header">
            <div class="page-header-copy">
              <p class="eyebrow">${icon("apps", 14)} Fiori Launchpad</p>
              <h1 class="page-title">Application Library</h1>
              <p class="page-subtitle">${allApps.length} enterprise applications are assigned to your ${escapeHtml(getRole().label)} role.</p>
            </div>

          </div>

          <div class="toolbar">
            <div class="filter-chips" role="group" aria-label="Filter applications by group">
              ${groups.map(group => `
                <button class="filter-chip ${appGroupFilter === group ? "active" : ""}" type="button" data-action="app-group-filter" data-filter="${escapeHtml(group)}" aria-pressed="${appGroupFilter === group}">
                  ${escapeHtml(displayAppGroup(group))}
                </button>
              `).join("")}
            </div>
            <label class="inline-search">
              <span class="sr-only">Filter applications</span>
              ${icon("search", 16)}
              <input id="appSearch" type="search" placeholder="Filter applications">
            </label>
          </div>

          <div class="app-library-sections" id="applicationGrid">
            ${apps.length ? (appGroupFilter === "All" ? groups.filter(group => group !== "All") : [appGroupFilter]).map(group => {
              const groupApps = apps.filter(app => (app.group || "Other") === group);
              return `<section class="app-group-section" aria-label="${escapeHtml(group)} applications">
                <div class="app-group-heading"><h2>${escapeHtml(displayAppGroup(group))}</h2><span>${groupApps.length} applications</span></div>
                <div class="launchpad-grid">${groupApps.map(renderAppTile).join("")}</div>
              </section>`;
            }).join("") : `
              <div class="empty-card">
                <span class="empty-icon">${icon("apps", 24)}</span>
                <strong>No applications assigned</strong>
                <span>Access to applications is configured by the staff administrator.</span>
              </div>
            `}
          </div>

          
        </main>
      `;
    }

    function renderNewsPage() {
      const news = roleItems("newsItems");
      return `
        <main class="page" id="mainContent">
          <div class="page-header">
            <div class="page-header-copy">
              <p class="eyebrow">${icon("news", 14)} Company News</p>
              <h1 class="page-title">News & Announcements</h1>
              <p class="page-subtitle">Updates for your company, team and location.</p>
            </div>
            <div class="page-actions">
              <span class="role-pill">${icon("lock", 14)} ${news.length} available</span>
            </div>
          </div>

          ${news.length ? `
            <section class="news-grid" aria-label="Company news">
              ${news.map(item => `
                <article class="news-card">
                  <div class="news-visual ${escapeHtml(item.theme || "")}">
                    ${icon(item.icon || "news", 42)}
                  </div>
                  <div class="news-content">
                    <span class="hero-label">${escapeHtml(item.eyebrow || item.category || "Update")}</span>
                    <h3>${escapeHtml(item.title)}</h3>
                    <p>${escapeHtml(item.summary)}</p>
                    <div class="hero-meta">
                      ${item.date ? `<span>${icon("calendar", 13)} ${escapeHtml(item.date)}</span>` : ""}
                      ${item.category ? `<span>${icon("news", 13)} ${escapeHtml(item.category)}</span>` : ""}
                    </div>
                    <button class="text-button" type="button" data-action="open-news" data-id="${escapeHtml(item.id)}">
                      ${escapeHtml(item.cta || "Read")} ${icon("arrowRight", 14)}
                    </button>
                  </div>
                </article>
              `).join("")}
            </section>
          ` : `
            <div class="empty-card">
              <span class="empty-icon">${icon("news", 24)}</span>
              <strong>No announcements available</strong>
              <span>There are no updates for your team right now.</span>
            </div>
          `}

          
        </main>
      `;
    }

    /* =========================================================
       Shared data helpers
       ========================================================= */
    function displayPortalValue(value) {
      if (value === undefined || value === null || value === "") return "—";
      if (typeof value === "boolean") return value ? "Yes" : "No";
      if (Array.isArray(value)) {
        const items = value.map(displayPortalValue).filter(item => item !== "—");
        return items.length ? items.join(", ") : "—";
      }
      if (typeof value === "object") {
        const preferred = value.label || value.name || value.title || value.displayName || value.value;
        if (preferred !== undefined) return displayPortalValue(preferred);
        try {
          return JSON.stringify(value);
        } catch {
          return "—";
        }
      }
      return String(value);
    }

    function firstRecordValue(record = {}, keys = [], fallback = "") {
      for (const key of keys) {
        if (!Object.prototype.hasOwnProperty.call(record, key)) continue;
        const value = record[key];
        if (value !== undefined && value !== null && value !== "") return value;
      }
      return fallback;
    }

    function hrRecordId(record = {}) {
      return String(firstRecordValue(record, ["id", "_id", "employeeId", "employeeNumber", "skId", "skID", "staffId"], ""));
    }

    function recordName(record = {}) {
      return String(firstRecordValue(
        record,
        ["displayName", "display_name", "fullName", "full_name", "name", "formalName"],
        [record.firstName || record.first_name, record.lastName || record.last_name].filter(Boolean).join(" ")
      ) || "Unnamed employee");
    }

    function recordInitials(record = {}) {
      const parts = [record.firstName || record.first_name, record.lastName || record.last_name].filter(Boolean);
      if (parts.length) return parts.map(value => String(value).charAt(0)).join("").slice(0, 2).toUpperCase();
      return recordName(record).split(/\s+/).filter(Boolean).slice(0, 2).map(value => value.charAt(0)).join("").toUpperCase() || "—";
    }

    function recordPhoto(record = {}) {
      return safeImageSource(firstRecordValue(record, [
        "badge_photo_url",
        "badgePhotoUrl",
        "badgePhoto",
        "photoUrl",
        "profilePhotoUrl",
        "avatarUrl",
        "imageUrl",
        "photo"
      ], ""));
    }

    function recordStatus(record = {}) {
      return displayPortalValue(firstRecordValue(record, ["employmentStatus", "status", "activeStatus"], record.active === false ? "Inactive" : "Active"));
    }

    function recordSearchText(record = {}) {
      return [
        recordName(record),
        firstRecordValue(record, ["skId", "skID", "employeeId", "employeeNumber"]),
        firstRecordValue(record, ["jobTitle", "positionTitle", "position", "role"]),
        firstRecordValue(record, ["assignedDepartment", "department", "departmentName"]),
        firstRecordValue(record, ["assignedBase", "station", "base", "baseAirportIata"]),
        firstRecordValue(record, ["corporateEmailAddress", "workEmail", "companyEmail", "email"])
      ].map(displayPortalValue).join(" ").toLowerCase();
    }

    function employeeById(id) {
      const target = String(id || "");
      return [...portalState.hr.staff, ...portalState.hr.archive].find(item => hrRecordId(item) === target) || null;
    }

    function selectedHrEmployee() {
      return employeeById(hrSelectedEmployeeId);
    }

    function renderObjectAvatar(record = {}, className = "hr-object-avatar") {
      const photo = recordPhoto(record);
      return `<span class="${className}">${photo ? `<img src="${escapeHtml(photo)}" alt="">` : escapeHtml(recordInitials(record))}</span>`;
    }

    function renderEmptyState(title, message, iconName = "info", action = "") {
      return `
        <div class="hr-empty">
          <div>
            <span class="empty-icon">${icon(iconName, 23)}</span>
            <strong>${escapeHtml(title)}</strong>
            <span>${escapeHtml(message)}</span>
            ${action}
          </div>
        </div>
      `;
    }

    function renderRecordTable(records, columns, options = {}) {
      const items = Array.isArray(records) ? records : [];
      if (!items.length) {
        return renderEmptyState(
          options.emptyTitle || "No records available",
          options.emptyMessage || "There are no records to show.",
          options.emptyIcon || "document"
        );
      }
      return `
        <div class="hr-table-scroll">
          <table class="data-table" data-sf-adaptive role="table">
            <thead role="rowgroup">
              <tr role="row">${columns.map(column => `<th scope="col" role="columnheader">${escapeHtml(column[0])}</th>`).join("")}</tr>
            </thead>
            <tbody role="rowgroup">
              ${items.map((record, index) => {
                const id = options.id ? options.id(record, index) : hrRecordId(record) || String(index);
                const selected = options.selectedId && String(options.selectedId) === String(id);
                const attributes = options.action
                  ? `class="hr-table-row ${selected ? "selected" : ""}" tabindex="0" data-action="${escapeHtml(options.action)}" data-id="${escapeHtml(id)}"`
                  : "";
                return `
                  <tr role="row" ${attributes}>
                    ${columns.map(column => {
                      const value = typeof column[1] === "function"
                        ? column[1](record, index)
                        : firstRecordValue(record, Array.isArray(column[1]) ? column[1] : [column[1]]);
                      const rendered = column[2] === "status"
                        ? statusBadge(displayPortalValue(value))
                        : escapeHtml(displayPortalValue(value));
                      return `<td role="cell" data-label="${escapeHtml(column[0])}">${rendered}</td>`;
                    }).join("")}
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      `;
    }

    function genericColumns(records) {
      const blocked = /password|secret|token|credential|nationalid|passportnumber|accountnumber|routingnumber|iban|wix.?member|^member_?id$|^contact_?id$|^_?id$/i;
      const preferred = [
        "name", "title", "status", "type", "category", "employeeId", "skId",
        "period", "date", "createdAt", "updatedAt", "amount", "currency", "owner"
      ];
      const keys = [];
      preferred.forEach(key => {
        if (records.some(record => record && Object.prototype.hasOwnProperty.call(record, key)) && !blocked.test(key)) keys.push(key);
      });
      records.slice(0, 5).forEach(record => {
        if (!record || typeof record !== "object") return;
        Object.keys(record).forEach(key => {
          if (keys.length >= 7 || keys.includes(key) || blocked.test(key)) return;
          const value = record[key];
          if (value === null || ["string", "number", "boolean"].includes(typeof value)) keys.push(key);
        });
      });
      return keys.slice(0, 7).map(key => [
        key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").replace(/\b\w/g, char => char.toUpperCase()),
        [key],
        /status|state/i.test(key) ? "status" : ""
      ]);
    }

    /* =========================================================
       Employee profile, directory and application workspaces
       ========================================================= */
    function renderProfilePage() {
      const profile = { ...portalState.payroll.profile, ...getProfile() };
      const role = getRole();
      const groups = profileFieldGroups.filter(group => group.tab === currentProfileTab);
      return `
        <main class="page" id="mainContent">
          <div class="page-header">
            <div class="page-header-copy">
              <p class="eyebrow">${icon("profile", 14)} Employee Central</p>
              <h1 class="page-title">My Employee Profile</h1>
              <p class="page-subtitle">Your current personal, employment, time, qualification, and compensation records.</p>
            </div>
            <div class="page-actions">
              <button class="secondary-button" type="button" data-action="edit-profile">${icon("settings", 16)} Edit self-service details</button>
            </div>
          </div>

          <section class="hr-object-header">
            ${renderObjectAvatar(profile)}
            <div class="hr-object-copy">
              <h2>${escapeHtml(role.userName)}</h2>
              <p>${escapeHtml(role.title)} · ${escapeHtml(role.location)} · ${escapeHtml(role.employeeId)}</p>
            </div>
            <div class="hr-object-actions">${statusBadge(recordStatus(profile))}</div>
          </section>

          <div class="hr-panel">
            <div class="hr-panel-body">
              <div class="hr-subtabs" role="tablist" aria-label="Employee profile sections">
                ${[["spotlight","Spotlight"],...profileTabs].map(([id, label]) => `
                  <button class="hr-subtab ${currentProfileTab === id ? "active" : ""}" type="button" data-action="profile-tab" data-view="${id}" role="tab" aria-selected="${currentProfileTab === id}">
                    ${escapeHtml(label)}
                  </button>
                `).join("")}
              </div>

              ${currentProfileTab==="employment"?EC.history():""}
              ${currentProfileTab==="spotlight"?EC.spotlight():groups.length ? groups.map(group => renderProfileGroup(group, profile)).join("") : renderEmptyState(
                "No profile fields",
                "No fields are configured for this profile section.",
                "profile"
              )}
            </div>
          </div>

          
        </main>
      `;
    }

    function renderProfileGroup(group, record) {
      return `
        <section class="section" aria-labelledby="profile-${escapeHtml(group.id)}">
          <div class="section-header">
            <div class="section-title-group">
              <h2 id="profile-${escapeHtml(group.id)}">${escapeHtml(group.title)}</h2>
              <p>${escapeHtml(group.control)}</p>
            </div>
          </div>
          <div class="detail-grid">
            ${group.fields.map(([label, keys]) => `
              <div class="detail-field">
                <span>${escapeHtml(label)}</span>
                <strong>${escapeHtml(profileFieldDisplay(label, firstRecordValue(record, keys)))}</strong>
              </div>
            `).join("")}
          </div>
        </section>
      `;
    }

    function profileFieldDisplay(label, raw) {
      const value=displayPortalValue(raw);
      if (/national id \/ last 4|passport number \/ last 4|work permit \/ visa number/i.test(label) && value !== "—") return value.slice(-4);
      return value;
    }

    function openProfileEditor() {
      const profile = getProfile();
      openDialog({
        id: "profile-editor",
        title: "Edit self-service details",
        subtitle: "Only fields approved for employee self-service are submitted.",
        body: `
          <form id="profileSelfServiceForm">
            <div class="hr-form-grid">
              ${editableProfileFields.map(field => {
                const value = field.sensitive ? "" : displayPortalValue(profile[field.key] === undefined ? "" : profile[field.key]);
                if (field.key === "homeAddressCountry") {
                  return `<label class="hr-field"><span>${escapeHtml(field.label)}</span><select class="hr-select" name="homeAddressCountry" autocomplete="country-name">${countryOptions(value === "—" ? "" : value)}</select></label>`;
                }
                if (field.type === "select") {
                  return `
                    <label class="hr-field">
                      <span>${escapeHtml(field.label)}</span>
                      <select class="hr-select" name="${escapeHtml(field.key)}">
                        ${field.options.map(option => `<option value="${escapeHtml(option)}" ${String(profile[field.key] || "") === option ? "selected" : ""}>${escapeHtml(option || "Choose")}</option>`).join("")}
                      </select>
                    </label>
                  `;
                }
                return `
                  <label class="hr-field">
                    <span>${escapeHtml(field.label)}</span>
                    <input class="hr-input" type="${escapeHtml(field.type || (field.autocomplete === "tel" ? "tel" : "text"))}" name="${escapeHtml(field.key)}" value="${value === "—" ? "" : escapeHtml(value)}" autocomplete="${escapeHtml(field.key === "homeAddressStreet" ? "address-line1" : field.autocomplete || "off")}" ${field.key === "homeAddressStreet" ? 'data-address-lookup="true"' : ""} ${field.sensitive ? 'placeholder="Leave blank to keep current value"' : ""}>
                    ${field.key === "homeAddressStreet" ? '<span class="sf-address-results" role="listbox" aria-label="Address suggestions"></span><small>Address search powered by Mapbox. You can also enter an address manually.</small>' : ""}
                  </label>
                `;
              }).join("")}
            </div>
          </form>
        `,
        footer: `
          <button class="ghost-button" type="button" data-action="close-dialog">Cancel</button>
          <button class="primary-button" type="submit" form="profileSelfServiceForm">${icon("check", 16)} Save changes</button>
        `
      });
    }

    function renderDirectoryPage() {
      const query = directoryQuery.trim().toLowerCase();
      const colleagues = portalState.colleagues.filter(item => !query || recordSearchText(item).includes(query));
      return `
        <main class="page" id="mainContent">
          <div class="page-header">
            <div class="page-header-copy">
              <p class="eyebrow">${icon("directory", 14)} People Directory</p>
              <h1 class="page-title">Colleagues</h1>
              <p class="page-subtitle">Find people across SKANDI.</p>
            </div>
            <div class="page-actions">
              <button class="secondary-button" type="button" data-action="refresh-directory">${icon("clock", 16)} Refresh directory</button>
            </div>
          </div>

          <div class="toolbar">
            <label class="inline-search">
              ${icon("search", 16)}
              <span class="sr-only">Search colleagues</span>
              <input id="directorySearch" type="search" value="${escapeHtml(directoryQuery)}" placeholder="Name, SK-ID, role, department or base">
            </label>
            <span class="role-pill">${icon("users", 14)} ${colleagues.length} result${colleagues.length === 1 ? "" : "s"}</span>
          </div>

          <section class="hr-panel">
            <div class="hr-panel-body flush">
              ${!portalState.colleaguesLoaded ? renderEmptyState(
                "Directory not loaded",
                "Your colleagues will appear here when the directory is available.",
                "directory",
                `<button class="primary-button" type="button" data-action="refresh-directory">${icon("directory", 16)} Load directory</button>`
              ) : renderRecordTable(colleagues, [
                ["Name", recordName],
                ["Job title", ["jobTitle", "position", "role"]],
                ["Department", ["department", "assignedDepartment"]],
                ["Base", ["station", "assignedBase", "base"]],
                ["SK-ID", ["skId", "employeeId"]],
                ["Email", ["corporateEmailAddress", "workEmail", "email"]]
              ], {
                action: "open-colleague",
                id: record => record.skId || record.corporateEmailAddress || record.displayName,
                emptyTitle: "No colleagues found",
                emptyMessage: "Try a different search or refresh the directory.",
                emptyIcon: "search"
              })}
            </div>
          </section>

          
        </main>
      `;
    }

    function openColleagueDialog(id) {
      const colleague = portalState.colleagues.find(item => String(item.skId || item.corporateEmailAddress || item.displayName) === String(id));
      if (!colleague) return;
      portalState.selectedColleague = colleague;
      openDialog({
        id: "colleague-detail",
        title: recordName(colleague),
        subtitle: displayPortalValue(firstRecordValue(colleague, ["jobTitle", "position", "role"])),
        body: `
          <div class="detail-grid">
            ${[
              ["SK-ID", ["skId", "employeeId"]],
              ["Department", ["department", "assignedDepartment"]],
              ["Base", ["station", "assignedBase", "base"]],
              ["Email", ["corporateEmailAddress", "workEmail", "email"]],
              ["Work phone", ["workPhone", "phoneWork", "officePhone"]]
            ].map(([label, keys]) => `
              <div class="detail-field">
                <span>${escapeHtml(label)}</span>
                <strong>${escapeHtml(displayPortalValue(firstRecordValue(colleague, keys)))}</strong>
              </div>
            `).join("")}
          </div>
        `,
        footer: EC.personLink(colleague.skId)+'<button class="primary-button" type="button" data-action="close-dialog">Close</button>'
      });
    }

    function renderAppWorkspacePage() {
      const app = roleItems("applicationTiles").find(item => item.id === currentAppId);
      if (!app) return renderAppsPage();
      const workspace = portalState.appWorkspaces[app.id] || defaultWorkspaceData;
      const metrics = Array.isArray(workspace.metrics) ? workspace.metrics : [];
      const rows = Array.isArray(workspace.rows) ? workspace.rows : [];
      const columns = Array.isArray(workspace.columns) ? workspace.columns : [];
      const links = portalState.usefulLinks.filter(roleAllows);
      return `
        <main class="page" id="mainContent">
          <div class="breadcrumb">
            <button type="button" data-route="apps">Applications</button>
            ${icon("arrowRight", 13)}
            <span>${escapeHtml(app.title)}</span>
          </div>

          <section class="app-object-header" style="--tile-color:${escapeHtml(app.color)};--tile-soft:${escapeHtml(app.soft)}">
            <span class="app-object-icon">${icon(app.icon, 30)}</span>
            <div class="app-object-copy">
              <h1>${escapeHtml(app.title)}</h1>
              <p>${escapeHtml(app.subtitle)}</p>
            </div>
            <div class="app-object-actions">
              ${app.path ? `<button class="primary-button" type="button" data-action="navigate-parent" data-path="${escapeHtml(app.path)}">${icon("arrowRight", 16)} Open system</button>` : ""}
            </div>
          </section>

          ${metrics.length ? `
            <section class="metric-grid">
              ${metrics.map(metric => renderMetricCard(metric[0], metric[1], metric[2] || "", app.icon)).join("")}
            </section>
          ` : ""}

          <div class="app-workspace">
            <section class="workspace-panel">
              <div class="panel-header">
                <h2>${escapeHtml(workspace.heading || "Application Data")}</h2>
                
              </div>
              <div class="data-table-wrap">
                ${rows.length && columns.length ? `
                  <table class="data-table">
                    <thead><tr>${columns.map(column => `<th>${escapeHtml(column)}</th>`).join("")}</tr></thead>
                    <tbody>
                      ${rows.map(row => `<tr>${columns.map((column, index) => `<td>${escapeHtml(displayPortalValue(row[index]))}</td>`).join("")}</tr>`).join("")}
                    </tbody>
                  </table>
                ` : renderEmptyState(
                  "No workspace records",
                  "This application can still be opened through its assigned route.",
                  app.icon
                )}
              </div>
            </section>

            <aside class="workspace-panel">
              <div class="panel-header"><h2>Related services</h2></div>
              <div class="side-list">
                ${links.length ? links.map(link => `
                  <button class="side-action" type="button" data-action="navigate-parent" data-path="${escapeHtml(link.path)}">
                    <span class="side-action-icon">${icon(link.icon, 18)}</span>
                    <span><strong>${escapeHtml(link.title)}</strong><span>${escapeHtml(link.subtitle)}</span></span>
                  </button>
                `).join("") : '<div class="search-empty">No related services were returned.</div>'}
              </div>
            </aside>
          </div>

          
        </main>
      `;
    }

    /* =========================================================
       HR Administration
       ========================================================= */
    function renderHrAdminPage() {
      const modules = allowedHrModules();
      if (!modules.length || portalState.hr.authorized === false) return renderHome();
      if (!canAccessHrModule(currentHrView)) currentHrView = modules[0][0];

      const bodyRenderers = {
        workforce: renderHrWorkforce,
        employee: renderHrEmployee,
        organization: renderHrOrganization,
        recruiting: renderHrRecruiting,
        performance: renderHrPerformance,
        badge: renderHrBadge,
        access: renderHrAccess
      };
      const renderBody = bodyRenderers[currentHrView] || bodyRenderers[modules[0][0]] || renderHrWorkforce;
      const canManageEmployees = canManageHrRecords();
      return `
        <main class="page hr-admin-page" id="mainContent">
          <section class="hr-admin-header">
            <div>
              <span class="hr-admin-kicker">${icon("lock", 14)} Role protected workspace</span>
              <h1>HR Administration</h1>
              <p>Your available modules are based on your assigned access.</p>
            </div>
            <div class="hr-admin-header-actions">
              <button class="secondary-button" type="button" data-action="hr-refresh">${icon("clock", 16)} Refresh</button>
              ${canManageEmployees ? `<button class="secondary-button" type="button" data-action="hr-new-employee">${icon("plus", 16)} Add employee</button>` : ""}
            </div>
          </section>

          <nav class="hr-module-nav" aria-label="HR modules">
            ${modules.map(([id, label, iconName]) => `
              <button class="hr-module-tab ${currentHrView === id ? "active" : ""}" type="button" data-action="hr-module" data-view="${id}" aria-current="${currentHrView === id ? "page" : "false"}">
                ${icon(iconName, 15)} ${escapeHtml(label)}
              </button>
            `).join("")}
          </nav>

          <div class="hr-module-body">${renderBody()}</div>
        </main>
      `;
    }

    function renderHrKpis(items) {
      return `
        <div class="hr-kpi-grid">
          ${items.map(([label, value, note]) => `
            <article class="hr-kpi">
              <span>${escapeHtml(label)}</span>
              <strong>${escapeHtml(displayPortalValue(value))}</strong>
              <small>${escapeHtml(note || "")}</small>
            </article>
          `).join("")}
        </div>
      `;
    }

    function isActiveEmployee(record) {
      if (record.active === false) return false;
      return !/inactive|terminated|archived|former|offboard/i.test(recordStatus(record));
    }

    function renderHrWorkforce() {
      const allStaff = [...portalState.hr.staff, ...portalState.hr.archive];
      let scoped = allStaff;
      if (hrWorkforceScope === "active") scoped = allStaff.filter(isActiveEmployee);
      if (hrWorkforceScope === "archive") scoped = allStaff.filter(record => !isActiveEmployee(record));
      const query = hrSearchQuery.trim().toLowerCase();
      if (query) scoped = scoped.filter(record => recordSearchText(record).includes(query));
      const selected = selectedHrEmployee();
      const departments = new Set(portalState.hr.staff.map(item => displayPortalValue(firstRecordValue(item, ["assignedDepartment", "department"]))).filter(value => value !== "—"));
      return `
        ${renderHrKpis([
          ["Active workforce", portalState.hr.staff.filter(isActiveEmployee).length, "Current employee records"],
          ["Archived", portalState.hr.archive.length, "Former or archived staff"],
          ["Departments", departments.size, "Represented in current data"],
          ["Compliance alerts", EC.reports(portalState.hr.reports).expiries.length, "Expiring credentials"]
        ])}

        <div class="hr-workbench-grid">
          <section class="hr-panel">
            <div class="hr-panel-header">
              <div><h2>Workforce Directory</h2><p>Employee Central master records</p></div>
              <div class="hr-panel-actions">
                <button class="primary-button" type="button" data-action="hr-new-employee">${icon("plus", 15)} New employee</button>
              </div>
            </div>
            <div class="hr-search-row">
              <label class="inline-search">
                ${icon("search", 16)}
                <span class="sr-only">Search workforce</span>
                <input id="hrWorkforceSearch" type="search" value="${escapeHtml(hrSearchQuery)}" placeholder="Name, SK-ID, role, department or base">
              </label>
              <div class="filter-chips">
                ${[
                  ["active", "Active"],
                  ["archive", "Archived"],
                  ["all", "All"]
                ].map(([id, label]) => `
                  <button class="filter-chip ${hrWorkforceScope === id ? "active" : ""}" type="button" data-action="hr-workforce-scope" data-view="${id}">${label}</button>
                `).join("")}
              </div>
            </div>
            <div class="hr-panel-body flush">
              ${renderRecordTable(scoped, [
                ["Employee", recordName],
                ["SK-ID", ["skId", "skID", "employeeId"]],
                ["Job title", ["jobTitle", "positionTitle", "position", "role"]],
                ["Department", ["assignedDepartment", "department"]],
                ["Base", ["assignedBase", "station", "base"]],
                ["Status", recordStatus, "status"]
              ], {
                action: "hr-select-employee",
                id: hrRecordId,
                selectedId: hrSelectedEmployeeId,
                emptyTitle: "No employee records",
                emptyMessage: "No records match the selected workforce scope.",
                emptyIcon: "users"
              })}
            </div>
          </section>

          <aside class="hr-panel">
            <div class="hr-panel-header"><div><h2>Selected Employee</h2><p>Quick record summary</p></div></div>
            <div class="hr-panel-body">
              ${selected ? `
                <div class="hr-object-header" style="grid-template-columns:48px minmax(0,1fr);box-shadow:none;margin:0 0 14px;padding:12px">
                  ${renderObjectAvatar(selected)}
                  <div class="hr-object-copy">
                    <h2>${escapeHtml(recordName(selected))}</h2>
                    <p>${escapeHtml(displayPortalValue(firstRecordValue(selected, ["jobTitle", "position", "role"])))}</p>
                  </div>
                </div>
                <div class="detail-grid">
                  ${[
                    ["SK-ID", ["skId", "employeeId"]],
                    ["Department", ["assignedDepartment", "department"]],
                    ["Base", ["assignedBase", "station", "base"]],
                    ["Manager", ["managerName", "reportsToName"]],
                    ["Hire date", ["hireDate", "startDate"]],
                    ["Status", ["employmentStatus", "status"]]
                  ].map(([label, keys]) => `
                    <div class="detail-field"><span>${label}</span><strong>${escapeHtml(displayPortalValue(firstRecordValue(selected, keys)))}</strong></div>
                  `).join("")}
                </div>
                <div class="hr-action-row" style="margin-top:14px">
                  <button class="primary-button" type="button" data-action="hr-open-selected">${icon("profile", 15)} Open full record</button>
                  <button class="ghost-button" type="button" data-action="hr-use-badge">${icon("profile", 15)} Badge</button>
                </div>
              ` : renderEmptyState("No employee selected", "Choose a workforce row to inspect the record.", "profile")}
            </div>
          </aside>
        </div>
      `;
    }


    function orgCatalog() {
      const live = portalState.hr?.orgCatalog;
      const valid = live && typeof live === "object" && live.ok === true;
      return {
        ok: valid,
        companyCode: String(live?.companyCode || SKANDI_COMPANY_CODE),
        departments: valid && Array.isArray(live.departments) ? live.departments : [],
        bases: valid && Array.isArray(live.bases) ? live.bases : [],
        roles: valid && Array.isArray(live.roles) ? live.roles : [],
        accessRoles: valid && Array.isArray(live.accessRoles) ? live.accessRoles : [],
        permissionPresets: valid && Array.isArray(live.permissionPresets) ? live.permissionPresets : [],
        roleBaseRules: valid && Array.isArray(live.roleBaseRules) ? live.roleBaseRules : [],
        countries: valid && Array.isArray(live.countries) ? live.countries : [],
        countryRules: valid && Array.isArray(live.countryRules) ? live.countryRules : [],
        baseJurisdictions: valid && Array.isArray(live.baseJurisdictions) ? live.baseJurisdictions : [],
        roleRequirements: valid && Array.isArray(live.roleRequirements) ? live.roleRequirements : [],
        audit: valid && Array.isArray(live.audit) ? live.audit : [],
        smartLogicVersion: valid ? String(live.smartLogicVersion || "") : ""
      };
    }

    function orgCatalogReady() {
      const c = orgCatalog();
      return c.ok && c.departments.length > 0 && c.bases.length > 0 && c.roles.length > 0 && c.permissionPresets.length > 0;
    }

    function orgRecordRoleId(record={}) {
      const c=orgCatalog();
      const explicit=String(firstRecordValue(record,["roleId","role_id","jobCode","job_code"],"")||"").trim().toUpperCase();
      if(explicit) return c.roles.find(r=>String(r.role_id||r.job_code).toUpperCase()===explicit)?.role_id||explicit;
      const title=String(firstRecordValue(record,["jobTitle","positionTitle","title"],"")||"").trim().toLowerCase();
      return c.roles.find(r=>String(r.title||"").trim().toLowerCase()===title)?.role_id||"";
    }
    function orgRecordDepartmentId(record={}) {
      const c=orgCatalog(), role=c.roles.find(r=>r.role_id===orgRecordRoleId(record));
      const explicit=String(firstRecordValue(record,["departmentId","department_id","departmentCode","department_code"],"")||"").trim().toUpperCase();
      if(explicit) return c.departments.find(d=>String(d.id).toUpperCase()===explicit||String(d.code).toUpperCase()===explicit)?.id||explicit;
      if(role?.department_id)return role.department_id;
      const text=String(firstRecordValue(record,["assignedDepartment","department","departmentName"],"")||"").trim().toLowerCase();
      return c.departments.find(d=>String(d.name||"").toLowerCase()===text)?.id||"";
    }
    function orgRecordBaseCode(record={}) {
      const c=orgCatalog();
      const explicit=String(firstRecordValue(record,["baseCode","base_code","assignedBaseId"],"")||"").trim().toUpperCase();
      if(explicit&&c.bases.some(b=>String(b.code).toUpperCase()===explicit))return explicit;
      const text=String(firstRecordValue(record,["assignedBase","base","station","baseAirportIata"],"")||"").trim().toLowerCase();
      return c.bases.find(b=>[b.code,b.name,b.city,b.airport_iata,b.destination_code].some(v=>String(v||"").toLowerCase()===text))?.code||"";
    }
    function orgRecordCountryCode(record={}) {
      const c=orgCatalog(),base=c.bases.find(b=>String(b.code)===String(orgRecordBaseCode(record)));
      const explicit=String(firstRecordValue(record,["employmentCountry","countryOfEmployment","countryCode","country_code","taxCountry"],"")||"").trim().toUpperCase();
      if(/^[A-Z]{2}$/.test(explicit)) return explicit;
      const byName=c.countryRules.find(rule=>String(rule.country_name||"").trim().toLowerCase()===explicit.toLowerCase());
      return byName?.country_code||String(base?.country_code||"").toUpperCase();
    }
    function orgCountryRule(code) {
      const target=String(code||"").toUpperCase();
      return orgCatalog().countryRules.find(r=>String(r.country_code||"").toUpperCase()===target)||null;
    }
    function orgBaseJurisdiction(code) {
      return orgCatalog().baseJurisdictions.find(r=>String(r.base_code||"").toUpperCase()===String(code||"").toUpperCase())||null;
    }
    function orgRoleRequirement(roleId) {
      return orgCatalog().roleRequirements.find(r=>String(r.role_id||"")===String(roleId||""))||null;
    }
    function orgPreset(id){return orgCatalog().permissionPresets.find(p=>String(p.preset_id||p.id)===String(id))||null}
    function orgOption(label,value,selected,disabled=false){return `<option value="${escapeHtml(value)}" ${String(value)===String(selected)?"selected":""} ${disabled?"disabled":""}>${escapeHtml(label)}</option>`}

    function orgEmploymentCountries(record={}) {
      const c=orgCatalog();
      const activePhysicalCountries=new Set(c.bases.filter(b=>b.active!==false&&String(b.country_code||"")).map(b=>String(b.country_code).toUpperCase()));
      let rows=c.countryRules.filter(r=>r.active!==false&&r.employment_enabled!==false&&activePhysicalCountries.has(String(r.country_code||"").toUpperCase()));
      const current=orgRecordCountryCode(record);
      if(current&&!rows.some(r=>String(r.country_code).toUpperCase()===current)){
        const currentRule=c.countryRules.find(r=>String(r.country_code||"").toUpperCase()===current);
        if(currentRule) rows=[currentRule,...rows];
      }
      return rows.sort((a,b)=>String(a.country_name||a.country_code).localeCompare(String(b.country_name||b.country_code)));
    }
    function orgBasesForCountry(countryCode, role=null) {
      const c=orgCatalog(),country=String(countryCode||"").toUpperCase();
      if(!country)return[];
      const virtual=new Set(["GLOBAL","REMOTE","EXTERNAL"]);
      let bases=c.bases.filter(b=>b.active!==false&&(String(b.country_code||"").toUpperCase()===country||virtual.has(String(b.code||"").toUpperCase())));
      if(role){
        const allowed=new Set(c.roleBaseRules.filter(x=>String(x.role_id)===String(role.role_id)&&x.active!==false).map(x=>String(x.base_code)));
        if(allowed.size) bases=bases.filter(b=>allowed.has(String(b.code)));
      }
      return bases;
    }
    function orgRolesForBase(baseCode,countryCode) {
      const c=orgCatalog(),base=String(baseCode||"");
      if(!base)return[];
      const roleIds=new Set(c.roleBaseRules.filter(x=>String(x.base_code)===base&&x.active!==false).map(x=>String(x.role_id)));
      const rows=roleIds.size?c.roles.filter(r=>r.active!==false&&roleIds.has(String(r.role_id))):[];
      return rows.sort((a,b)=>String(a.title||"").localeCompare(String(b.title||"")));
    }
    function orgDepartmentsForBase(baseCode, countryCode) {
      const departmentIds = new Set(orgRolesForBase(baseCode, countryCode).map(role => String(role.department_id || "")));
      return orgCatalog().departments.filter(dept => dept.active !== false && departmentIds.has(String(dept.id)))
        .sort((a,b) => String(a.name || a.code).localeCompare(String(b.name || b.code)));
    }
    function orgManagerCandidates(role,baseCode,record={}){
      if(!role?.reports_to_role_id)return[];
      const currentId=hrRecordId(record);
      const candidates=portalState.hr.staff.filter(item=>{
        if(hrRecordId(item)===currentId)return false;
        return orgRecordRoleId(item)===role.reports_to_role_id && firstRecordValue(item,["active"],true)!==false;
      });
      const same=candidates.filter(item=>orgRecordBaseCode(item)===baseCode);
      return same.length?same:candidates;
    }
    function orgManagerOptionLabel(item){
      return `${recordName(item)}${firstRecordValue(item,["skId","employeeId"],"")?` · ${firstRecordValue(item,["skId","employeeId"],"")}`:""}${orgRecordBaseCode(item)?` · ${orgRecordBaseCode(item)}`:""}`;
    }

    function smartFieldLabel(key="") {
      const labels={
        firstName:"First Name",lastName:"Last Name",corporateEmailAddress:"Corporate Email",employmentCountry:"Employment Country",
        employmentType:"Employment Type",hireDate:"Hire Date",homeAddressStreet:"Residential Street",homeAddressCity:"City",
        homeAddressState:"State",homeAddressProvince:"Province",homeAddressPostalCode:"Postal / ZIP",workEligibilityStatus:"Work Eligibility",
        contractStatus:"Employment Contract",personalIdentityStatus:"Personal Identity",nationalIdentityStatus:"National Identity / D-number",
        taxCardStatus:"Tax Card",taxWithholdingStatus:"Tax Withholding",taxIdentityStatus:"Tax Identity",socialSecurityRegistrationStatus:"Social Security Registration",
        erganiRegistrationStatus:"ERGANI Registration",i9Status:"I-9",classificationStatus:"Worker Classification",standardWeeklyHours:"Standard Weekly Hours",
        provinceOfEmployment:"Province of Employment",td1FederalStatus:"Federal TD1",td1ProvincialStatus:"Provincial TD1",sinStatus:"SIN Status",
        dpaeStatus:"DPAE",airportBadgeStatus:"Airport Badge",airportBadgeAuthority:"Airport Badge Authority",airportDutyCertified:"Airport Duty Certification",
        managerTrainingStatus:"Manager Training",currency:"Payroll Currency",compensationType:"Compensation Type",payFrequency:"Pay Frequency",
        taxRegion:"Payroll / Tax Region",bankStatus:"Bank Setup Status"
      };
      return labels[key]||String(key).replace(/([a-z0-9])([A-Z])/g,"$1 $2").replace(/^./,c=>c.toUpperCase());
    }
    function allProfileFieldKeys() {
      const set=new Set();
      profileFieldGroups.forEach(group=>group.fields.forEach(([,keys])=>(Array.isArray(keys)?keys:[]).forEach(key=>set.add(key))));
      return set;
    }
    function smartRequirementValue(record,key) {
      return firstRecordValue(record,[key], "");
    }
    function smartFieldRule(countryRule,key) {
      return (countryRule?.field_rules&&countryRule.field_rules[key])||{};
    }
    function smartFallbackOptions(key) {
      const map={
        airportBadgeStatus:["Not required","Pending","Requested","Issued","Expired"],
        airportDutyCertified:["No","Pending","Certified"],
        managerTrainingStatus:["Not required","Pending","Complete"],
        contractStatus:["Draft","Issued","Signed","Updated"],
        bankStatus:["not_verified","pending","verified"],
        compensationType:["Hourly","Salary"],
        workEligibilityStatus:["Pending","Verified","Reverification required","Not applicable"]
      };
      return map[key]||[];
    }
    function renderSmartDynamicField(record,key,countryRule,required=true) {
      const rule=smartFieldRule(countryRule,key), options=Array.isArray(rule.options)&&rule.options.length?rule.options:smartFallbackOptions(key);
      const value=String(smartRequirementValue(record,key)||"");
      const label=smartFieldLabel(key);
      if(options.length){
        return `<label class="hr-field"><span>${escapeHtml(label)}${required?" *":""}</span><select class="hr-select" name="${escapeHtml(key)}" ${required?"required":""}><option value="">Select</option>${options.map(x=>orgOption(x,x,value)).join("")}</select></label>`;
      }
      const type=/Date$|At$/.test(key)?"date":/Hours|Percent|Rate/.test(key)?"number":"text";
      return `<label class="hr-field"><span>${escapeHtml(label)}${required?" *":""}</span><input class="hr-input" type="${type}" name="${escapeHtml(key)}" value="${escapeHtml(value)}" ${required?"required":""}></label>`;
    }
    function smartRequirements(record={},countryCode="",roleId="",baseCode="") {
      const country=orgCountryRule(countryCode),roleReq=orgRoleRequirement(roleId),jurisdiction=orgBaseJurisdiction(baseCode);
      const hr=[...new Set([...(country?.required_hr_fields||[]),...(roleReq?.required_hr_fields||[])])];
      const payroll=[...new Set([...(country?.required_payroll_fields||[]),...(roleReq?.required_payroll_fields||[])])];
      const docs=[...new Set(roleReq?.required_documents||[])];
      return {country,roleReq,jurisdiction,hr,payroll,docs};
    }
    function renderSmartRequirements(record={},countryCode="",roleId="",baseCode="") {
      const req=smartRequirements(record,countryCode,roleId,baseCode);
      if(!req.country) return `<div class="org-warning">Select Country of Employment first. The HR requirements will then be loaded from the System. Payroll setup remains in the separate Payroll application.</div>`;
      const known=allProfileFieldKeys(),dynamic=req.hr.filter(key=>!known.has(key));
      const missing=req.hr.filter(key=>!String(smartRequirementValue(record,key)||"").trim());
      return `
        <div class="org-smart-requirements" id="orgSmartRequirements">
          <div class="org-provision-grid" style="margin-top:10px">
            <div class="org-derived"><span>Payroll Reference Currency</span><strong>${escapeHtml(req.country.currency_code||"—")}</strong></div>
            <div class="org-derived"><span>Bank Scheme</span><strong>${escapeHtml(req.country.bank_scheme||"—")}</strong></div>
            <div class="org-derived"><span>Payroll Reference Region</span><strong>${escapeHtml(req.jurisdiction?.payroll_region||"—")}</strong></div>
            <div class="org-derived"><span>Legal Work Location</span><strong>${escapeHtml(req.jurisdiction?.legal_work_location||"—")}</strong></div>
          </div>
          <div class="hr-note ${missing.length?"warning":""}" style="margin-top:10px">
            <strong>${missing.length?`${missing.length} required HR field${missing.length===1?"":"s"} still incomplete`:"Country/role HR requirements complete"}</strong>
            <div style="margin-top:6px">${req.hr.map(key=>`<span class="org-permission-chip">${escapeHtml(smartFieldLabel(key))}</span>`).join("")}</div>
          </div>
          ${dynamic.length?`<div class="section" style="margin-top:10px"><div class="section-header"><div class="section-title-group"><h2>Country & Role Requirements</h2><p>Shown because of the selected country/base/position.</p></div></div><div class="hr-form-grid">${dynamic.map(key=>renderSmartDynamicField(record,key,req.country,true)).join("")}</div></div>`:""}
          ${req.docs.length?`<div class="hr-note" style="margin-top:10px"><strong>Required documents</strong><div style="margin-top:6px">${req.docs.map(x=>`<span class="org-permission-chip">${escapeHtml(String(x).replace(/_/g," "))}</span>`).join("")}</div></div>`:""}
        </div>`;
    }

    function renderOrgProvisionCard(record={}){
      if (!orgCatalogReady()) {
        return `<div class="org-provision-card" id="orgProvisionCard"><div class="org-provision-head"><div><h3>Employment Assignment</h3><p>Organization data is temporarily unavailable.</p></div></div><div class="org-warning">Reload departments, bases and positions before changing an assignment.</div><div style="margin-top:10px"><button class="secondary-button" type="button" data-action="hr-org-refresh">Reload organization data</button></div></div>`;
      }
      const c=orgCatalog(),countryCode=orgRecordCountryCode(record),baseCode=orgRecordBaseCode(record),roleId=orgRecordRoleId(record);
      const countries=orgEmploymentCountries(record),baseChoices=orgBasesForCountry(countryCode);
      const currentRole=c.roles.find(r=>r.role_id===roleId)||null;
      const departmentId=currentRole?.department_id||orgRecordDepartmentId(record);
      const departmentChoices=orgDepartmentsForBase(baseCode,countryCode);
      const roleChoices=orgRolesForBase(baseCode,countryCode).filter(r=>String(r.department_id)===String(departmentId));
      const role=roleChoices.find(r=>r.role_id===roleId)||null,dept=c.departments.find(d=>d.id===departmentId);
      const managers=orgManagerCandidates(role,baseCode,record),preset=orgPreset(role?.permission_preset_id),permissions=Array.isArray(preset?.permission_keys)?preset.permission_keys:[];
      const currentManager=String(firstRecordValue(record,["managerAgentUserId","manager_agent_user_id"],"")||"");
      const base=c.bases.find(b=>String(b.code)===String(baseCode));
      return `<div class="org-provision-card" id="orgProvisionCard">
        <div class="org-provision-head"><div><h3>Smart Employment Assignment</h3><p>Start with Country of Employment. SuccessFactors then limits bases, positions, department, manager, compliance requirements and payroll reference context to valid System records. Payroll itself remains separate.</p></div><span class="status-badge info">System controlled</span></div>
        <div class="org-provision-grid">
          <label class="hr-field"><span>1. Country of Employment</span><select class="hr-select" id="orgCountrySelect" name="employmentCountry" required><option value="">Select country first</option>${countries.map(r=>orgOption(`${r.country_code} · ${r.country_name}`,r.country_code,countryCode,r.employment_enabled===false)).join("")}</select></label>
          <label class="hr-field"><span>2. Base / Work Location</span><select class="hr-select" id="orgBaseSelect" name="baseCode" ${countryCode?"":"disabled"} required><option value="">${countryCode?"Select eligible base":"Select country first"}</option>${baseChoices.map(b=>orgOption(`${b.code} · ${b.name}`,b.code,baseCode)).join("")}</select></label>
          <label class="hr-field"><span>3. Department</span><select class="hr-select" id="orgDepartmentSelect" ${baseCode?"":"disabled"} required><option value="">${baseCode?"Select department":"Select base first"}</option>${departmentChoices.map(d=>orgOption(d.name||d.code,d.id,departmentId)).join("")}</select></label>
          <label class="hr-field"><span>4. Position / Job Title</span><select class="hr-select" id="orgRoleSelect" name="roleId" ${departmentId?"":"disabled"} required><option value="">${departmentId?"Select position":"Select department first"}</option>${roleChoices.map(r=>orgOption(r.title,r.role_id,roleId)).join("")}</select></label>
          <label class="hr-field"><span>5. Manager</span><select class="hr-select" id="orgManagerSelect" name="managerAgentUserId" ${role?.reports_to_role_id?"":"disabled"}><option value="">${role?.reports_to_role_id?(managers.length?"Auto / select valid manager":`No active ${escapeHtml(role.reports_to_title||role.reports_to_role_id)} found`):"No manager required"}</option>${managers.map(m=>orgOption(orgManagerOptionLabel(m),hrRecordId(m),currentManager)).join("")}</select></label>
          <label class="hr-field"><span>Effective From</span><input class="hr-input" type="date" name="effectiveFrom" value="${escapeHtml(String(firstRecordValue(record,["orgEffectiveFrom","effectiveFrom"],new Date().toISOString().slice(0,10))).slice(0,10))}" required></label>
          <label class="hr-field"><span>Job Code</span><input class="hr-input org-system-field" id="orgJobCodeDisplay" value="${escapeHtml(role?.job_code||role?.role_id||"")}" readonly></label>
        </div>
        <input type="hidden" name="companyCode" value="${escapeHtml(c.companyCode||"SK01")}">
        <input type="hidden" id="orgJobCodeValue" name="jobCode" value="${escapeHtml(role?.job_code||role?.role_id||"")}">
        <input type="hidden" id="orgJobTitleValue" name="jobTitle" value="${escapeHtml(role?.title||firstRecordValue(record,["jobTitle"],""))}">
        <input type="hidden" id="orgDepartmentIdValue" name="departmentId" value="${escapeHtml(departmentId||"")}">
        <input type="hidden" id="orgDepartmentNameValue" name="assignedDepartment" value="${escapeHtml(dept?.name||firstRecordValue(record,["assignedDepartment","department"],""))}">
        <input type="hidden" id="orgDepartmentCodeValue" name="departmentCode" value="${escapeHtml(dept?.code||"")}">
        <input type="hidden" id="orgAssignedBaseValue" name="assignedBase" value="${escapeHtml(baseCode)}">
        <input type="hidden" id="orgStationValue" name="station" value="${escapeHtml(base?.airport_iata||base?.destination_code||base?.code||"")}">
        <input type="hidden" id="orgCountryCodeValue" name="countryCode" value="${escapeHtml(countryCode)}">
        <input type="hidden" id="orgTaxCountryValue" name="taxCountry" value="${escapeHtml(countryCode)}">
        <input type="hidden" id="orgManagerNameValue" name="managerName" value="${escapeHtml(firstRecordValue(record,["managerName"],""))}">
        <input type="hidden" id="orgManagerSkIdValue" name="managerSkId" value="${escapeHtml(firstRecordValue(record,["managerSkId"],""))}">
        <input type="hidden" id="orgManagerEmailValue" name="managerEmail" value="${escapeHtml(firstRecordValue(record,["managerEmail"],""))}">
        <input type="hidden" id="orgAccessRoleValue" name="accessRole" value="${escapeHtml(role?.default_access_role||firstRecordValue(record,["accessRole"],""))}">
        <input type="hidden" id="orgPermissionPresetValue" name="permissionPreset" value="${escapeHtml(role?.permission_preset_id||firstRecordValue(record,["permissionPreset"],""))}">
        <input type="hidden" id="orgCurrencyValue" name="currency" value="${escapeHtml(orgCountryRule(countryCode)?.currency_code||"")}">
        <input type="hidden" id="orgTaxRegionValue" name="taxRegion" value="${escapeHtml(orgBaseJurisdiction(baseCode)?.payroll_region||"")}">
        <div class="org-provision-grid" style="margin-top:10px">
          <div class="org-derived"><span>Department</span><strong id="orgDerivedDepartment">${escapeHtml(dept?.name||"—")}</strong></div>
          <div class="org-derived"><span>Reports To Role</span><strong id="orgDerivedReportsTo">${escapeHtml(role?.reports_to_title||"—")}</strong></div>
          <div class="org-derived"><span>Access Role</span><strong id="orgDerivedAccessRole">${escapeHtml(role?.default_access_role||"—")}</strong></div>
          <div class="org-derived"><span>Permission Preset</span><strong id="orgDerivedPreset">${escapeHtml(role?.permission_preset_id||"—")}</strong></div>
          <div class="org-derived" style="grid-column:span 2"><span>Permission Preview</span><div class="org-permission-chips" id="orgPermissionPreview">${permissions.length?permissions.map(x=>`<span class="org-permission-chip">${escapeHtml(x)}</span>`).join(""):'<strong>—</strong>'}</div></div>
        </div>
        ${!hrEmployeeDraftMode&&canManageHrRecords()?`<div class="hr-action-row"><button type="button" class="primary-button" data-action="ec" data-id="assignment">Submit job change</button><span>Current access stays in effect until approval and activation.</span></div>`:""}
        <div id="orgSmartRequirementsHost">${renderSmartRequirements(record,countryCode,role?.role_id||"",baseCode)}</div>
        ${role?.reports_to_role_id&&!managers.length?`<div class="org-warning">This position reports to <b>${escapeHtml(role.reports_to_title||role.reports_to_role_id)}</b>, but no active employee currently holds that reporting role.</div>`:""}
      </div>`;
    }

    function renderOrgManagedField(label,name,record){
      const derived={
        "Role":()=>orgCatalog().roles.find(x=>x.role_id===orgRecordRoleId(record))?.default_access_role||firstRecordValue(record,["role"],""),
        "Job Title":()=>orgCatalog().roles.find(x=>x.role_id===orgRecordRoleId(record))?.title||firstRecordValue(record,["jobTitle"],""),
        "Job Code":()=>orgCatalog().roles.find(x=>x.role_id===orgRecordRoleId(record))?.job_code||orgRecordRoleId(record),
        "Assigned Department":()=>orgCatalog().departments.find(x=>x.id===orgRecordDepartmentId(record))?.name||firstRecordValue(record,["assignedDepartment","department"],""),
        "Department Code":()=>orgCatalog().departments.find(x=>x.id===orgRecordDepartmentId(record))?.code||firstRecordValue(record,["departmentCode"],""),
        "Assigned Base":()=>orgCatalog().bases.find(x=>x.code===orgRecordBaseCode(record))?.name||firstRecordValue(record,["assignedBase","base"],""),
        "Base Code":()=>orgRecordBaseCode(record),
        "Base Airport IATA":()=>orgCatalog().bases.find(x=>x.code===orgRecordBaseCode(record))?.airport_iata||firstRecordValue(record,["baseAirportIata","station"],""),
        "Manager Name":()=>firstRecordValue(record,["managerName"],""),"Manager SK-ID":()=>firstRecordValue(record,["managerSkId"],""),"Manager Email":()=>firstRecordValue(record,["managerEmail"],""),
        "Access Role":()=>orgCatalog().roles.find(x=>x.role_id===orgRecordRoleId(record))?.default_access_role||firstRecordValue(record,["accessRole"],""),
        "Permission Preset":()=>orgCatalog().roles.find(x=>x.role_id===orgRecordRoleId(record))?.permission_preset_id||firstRecordValue(record,["permissionPreset"],""),
        "Employment Country":()=>orgRecordCountryCode(record),
        "Tax Country":()=>orgRecordCountryCode(record),
        "Tax Region":()=>orgBaseJurisdiction(orgRecordBaseCode(record))?.payroll_region||firstRecordValue(record,["taxRegion"],"")
      };
      if(!derived[label])return"";
      const value=displayPortalValue(derived[label]());
      return `<label class="hr-field"><span>${escapeHtml(label)}</span><input class="hr-input org-system-field" value="${escapeHtml(value==='—'?'':value)}" readonly><small style="color:var(--sap-text-muted)">Controlled by Smart Employment Assignment above.</small></label>`;
    }

    function syncOrgProvisionForm(changed=""){
      const card=document.getElementById("orgProvisionCard");if(!card)return;
      const c=orgCatalog(),countrySel=document.getElementById("orgCountrySelect"),baseSel=document.getElementById("orgBaseSelect"),deptSel=document.getElementById("orgDepartmentSelect"),roleSel=document.getElementById("orgRoleSelect"),managerSel=document.getElementById("orgManagerSelect");
      if(changed==="country"){if(baseSel)baseSel.value="";if(deptSel)deptSel.value="";if(roleSel)roleSel.value="";if(managerSel)managerSel.value=""}
      if(changed==="base"){if(deptSel)deptSel.value="";if(roleSel)roleSel.value="";if(managerSel)managerSel.value=""}
      if(changed==="department"){if(roleSel)roleSel.value="";if(managerSel)managerSel.value=""}
      const countryCode=String(countrySel?.value||"").toUpperCase();
      const baseChoices=orgBasesForCountry(countryCode);
      let baseCode=baseSel?.value||"";
      if(baseSel){
        baseSel.disabled=!countryCode;
        baseSel.innerHTML=`<option value="">${countryCode?"Select eligible base":"Select country first"}</option>`+baseChoices.map(b=>orgOption(`${b.code} · ${b.name}`,b.code,baseCode)).join("");
        if(!baseChoices.some(b=>String(b.code)===String(baseCode)))baseCode="";
        baseSel.value=baseCode;
      }
      const departments=orgDepartmentsForBase(baseCode,countryCode);
      let departmentId=deptSel?.value||"";
      if(deptSel){
        deptSel.disabled=!baseCode;
        deptSel.innerHTML=`<option value="">${baseCode?"Select department":"Select base first"}</option>`+departments.map(d=>orgOption(d.name||d.code,d.id,departmentId)).join("");
        if(!departments.some(d=>String(d.id)===String(departmentId)))departmentId="";
        deptSel.value=departmentId;
      }
      const roleChoices=orgRolesForBase(baseCode,countryCode).filter(r=>String(r.department_id)===String(departmentId));
      let roleId=roleSel?.value||"",role=roleChoices.find(r=>String(r.role_id)===String(roleId))||null;
      if(roleSel){
        roleSel.disabled=!departmentId;
        roleSel.innerHTML=`<option value="">${departmentId?"Select position":"Select department first"}</option>`+roleChoices.map(r=>orgOption(r.title,r.role_id,roleId)).join("");
        if(!role)roleId="";
        roleSel.value=roleId;
      }
      const dept=c.departments.find(d=>String(d.id)===String(departmentId)),base=c.bases.find(b=>String(b.code)===String(baseCode));
      const managers=orgManagerCandidates(role,baseCode,selectedHrEmployee()||{}),managerCurrent=managerSel?.value||"";
      if(managerSel){
        managerSel.disabled=!role?.reports_to_role_id;
        managerSel.innerHTML=`<option value="">${role?.reports_to_role_id?(managers.length?"Auto / select valid manager":`No active ${role.reports_to_title||role.reports_to_role_id} found`):"No manager required"}</option>`+managers.map(m=>orgOption(orgManagerOptionLabel(m),hrRecordId(m),managerCurrent)).join("");
        if(managers.length===1)managerSel.value=hrRecordId(managers[0]);
      }
      const manager=managers.find(m=>hrRecordId(m)===managerSel?.value)||null,preset=orgPreset(role?.permission_preset_id),permissions=Array.isArray(preset?.permission_keys)?preset.permission_keys:[],countryRule=orgCountryRule(countryCode),jurisdiction=orgBaseJurisdiction(baseCode);
      const val=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v||""};
      val("orgJobCodeDisplay",role?.job_code||role?.role_id);val("orgJobCodeValue",role?.job_code||role?.role_id);val("orgJobTitleValue",role?.title);val("orgDepartmentIdValue",dept?.id);val("orgDepartmentNameValue",dept?.name);val("orgDepartmentCodeValue",dept?.code);val("orgAssignedBaseValue",base?.code);val("orgStationValue",base?.airport_iata||base?.destination_code||base?.code);val("orgCountryCodeValue",countryCode);val("orgTaxCountryValue",countryCode);val("orgCurrencyValue",countryRule?.currency_code);val("orgTaxRegionValue",jurisdiction?.payroll_region);val("orgManagerNameValue",manager?recordName(manager):"");val("orgManagerSkIdValue",manager?firstRecordValue(manager,["skId","employeeId"],""):"");val("orgManagerEmailValue",manager?firstRecordValue(manager,["corporateEmailAddress","email"],""):"");val("orgAccessRoleValue",role?.default_access_role);val("orgPermissionPresetValue",role?.permission_preset_id);
      const txt=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v||"—"};
      txt("orgDerivedDepartment",dept?.name);txt("orgDerivedReportsTo",role?.reports_to_title);txt("orgDerivedAccessRole",role?.default_access_role);txt("orgDerivedPreset",role?.permission_preset_id);
      const pp=document.getElementById("orgPermissionPreview");if(pp)pp.innerHTML=permissions.length?permissions.map(x=>`<span class="org-permission-chip">${escapeHtml(x)}</span>`).join(""):"<strong>—</strong>";
      const host=document.getElementById("orgSmartRequirementsHost");
      const draftKey=hrEmployeeDraftMode?"__new__":hrSelectedEmployeeId;
      const values={...(selectedHrEmployee()||{}),...(hrEmployeeDrafts.get(draftKey)||{}),...serializeForm(card.closest("form"))};
      if(host)host.innerHTML=renderSmartRequirements(values,countryCode,role?.role_id||"",baseCode);
    }

    function renderHrEmployee() {
      const selected = hrEmployeeDraftMode ? {} : selectedHrEmployee();
      if (!selected && !hrEmployeeDraftMode) {
        return `
          <section class="hr-panel">
            ${renderEmptyState(
              "Select an employee",
              "Choose a record from Workforce or start a new employee record.",
              "profile",
              `<button class="primary-button" type="button" data-action="hr-new-employee">${icon("plus", 16)} Add employee</button>`
            )}
          </section>
        `;
      }
      const draftKey=hrEmployeeDraftMode?"__new__":hrRecordId(selected);
      const record={...(selected || {}), ...(hrEmployeeDrafts.get(draftKey) || {})};
      const groups = profileFieldGroups.filter(group => group.tab === currentHrEmployeeTab);
      const title = hrEmployeeDraftMode ? "New Employee" : recordName(record);
      return `
        <section class="hr-object-header">
          ${renderObjectAvatar(record)}
          <div class="hr-object-copy">
            <h2>${escapeHtml(title)}</h2>
            <p>${hrEmployeeDraftMode ? "Create an Employee Central record" : `${escapeHtml(displayPortalValue(firstRecordValue(record, ["jobTitle", "position", "role"])))} · ${escapeHtml(displayPortalValue(firstRecordValue(record, ["skId", "employeeId"])))}`}</p>
          </div>
          <div class="hr-object-actions hr-action-row">
            ${!hrEmployeeDraftMode ? `<button class="semantic-button danger" type="button" data-action="hr-archive-employee">${icon("warning", 15)} Archive</button>` : ""}
            <button class="primary-button" type="submit" form="hrEmployeeForm">${icon("check", 15)} Save employee</button>
          </div>
        </section>

        <section class="hr-panel">
          <div class="hr-panel-body">
            <div class="hr-subtabs" role="tablist" aria-label="Employee record sections">
              ${profileTabs.map(([id, label]) => `
                <button class="hr-subtab ${currentHrEmployeeTab === id ? "active" : ""}" type="button" data-action="hr-employee-tab" data-view="${id}" role="tab" aria-selected="${currentHrEmployeeTab === id}">
                  ${escapeHtml(label)}
                </button>
              `).join("")}
            </div>

            ${currentHrEmployeeTab==="employment"&&!hrEmployeeDraftMode?EC.history(record):""}
            <form id="hrEmployeeForm">
              <input type="hidden" name="recordId" value="${escapeHtml(hrRecordId(record))}">
              <div class="hr-note" style="margin-bottom:14px">Changes are saved to the employee record.</div>
              ${currentHrEmployeeTab === "employment" ? renderOrgProvisionCard(record || {}) : ""}
              ${groups.map(group => `
                <section class="section">
                  <div class="section-header">
                    <div class="section-title-group"><h2>${escapeHtml(group.title)}</h2><p>${escapeHtml(group.control)}</p></div>
                  </div>
                  <div class="hr-form-grid">
                    ${group.fields.map(([label, keys]) => renderHrField(label, keys, record)).join("")}
                  </div>
                </section>
              `).join("")}
            </form>
          </div>
        </section>
      `;
    }

    function renderHrField(label, keys, record) {
      const name = keys[0];
      const orgManaged = ["Role","Job Title","Job Code","Assigned Department","Department Code","Assigned Base","Base Code","Base Airport IATA","Manager Name","Manager SK-ID","Manager Email","Access Role","Permission Preset"].includes(label);
      if (currentHrEmployeeTab === "employment" && orgManaged) return renderOrgManagedField(label,name,record);
      const raw = firstRecordValue(record, keys, "");
      const value = raw === undefined || raw === null ? "" : displayPortalValue(raw);
      if (label === "SK-ID") return `<label class="hr-field"><span>SK-ID</span><input class="hr-input" readonly value="${escapeHtml(value === "—" ? "" : value)}"><small style="color:var(--sap-text-muted)">Assigned automatically when the employee is created.</small></label>`;
      if (["Full Name", "Employment Status", "Active"].includes(label)) {
        return `<label class="hr-field"><span>${escapeHtml(label)}</span><input class="hr-input org-system-field" ${label === "Full Name" ? 'data-derived-full-name="true"' : ""} value="${escapeHtml(value === "—" ? "" : value)}" readonly><small>${label === "Full Name" ? "Based on the employee's name." : "Managed through the employee lifecycle."}</small></label>`;
      }
      const multiline = /notes|goals|records|checks|timestamps|skills|languages|certifications|plan|feedback|permissions|groups|apps/i.test(name) || value.length > 90;
      const externalSystemOwned = currentHrEmployeeTab === "time" || currentHrEmployeeTab === "compensation" || label === "Roster Group";
      const cleanValue = value === "—" ? "" : value;
      const countryField = ["nationalIdCountry", "passportCountry", "homeAddressCountry"].includes(name);
      const options = {
        nationalIdType: ["National ID", "Social Security number", "Tax identification number", "Other"],
        workEligibilityStatus: ["Pending", "Verified", "Reverification required", "Not applicable"],
        addressType: ["Home", "Mailing", "Other"]
      }[name];
      if (!externalSystemOwned && countryField) return `<label class="hr-field"><span>${escapeHtml(label)}</span><select class="hr-select" name="${escapeHtml(name)}">${countryOptions(cleanValue)}</select></label>`;
      if (!externalSystemOwned && options) {
        const choices = cleanValue && !options.includes(cleanValue) ? [cleanValue, ...options] : options;
        return `<label class="hr-field"><span>${escapeHtml(label)}</span><select class="hr-select" name="${escapeHtml(name)}"><option value="">Select</option>${choices.map(option => orgOption(option, option, cleanValue)).join("")}</select></label>`;
      }
      const lastFour = ["nationalIdLast4", "passportNumberLast4", "workPermitNumberLast4"].includes(name);
      const invalidLegacy = lastFour && cleanValue && !/^[a-z0-9]{4}$/i.test(cleanValue);
      const dateField = !externalSystemOwned && (/Date$/.test(name) || /Expiry$/.test(name));
      const invalidLegacyDate = dateField && cleanValue && !/^\d{4}-\d{2}-\d{2}/.test(cleanValue);
      const inputName = invalidLegacy || invalidLegacyDate ? `data-field-name="${escapeHtml(name)}"` : `name="${escapeHtml(name)}"`;
      const inputType = dateField ? "date" : /email/i.test(name) ? "email" : /phone|mobile/i.test(name) ? "tel" : "text";
      const addressAttrs = name === "homeAddressStreet" ? ' autocomplete="address-line1" data-address-lookup="true"' : name === "homeAddressCity" ? ' autocomplete="address-level2"' : name === "homeAddressState" ? ' autocomplete="address-level1"' : name === "homeAddressPostalCode" ? ' autocomplete="postal-code"' : "";
      return `
        <label class="hr-field ${multiline ? "wide" : ""}">
          <span>${escapeHtml(label)}</span>
          ${multiline
            ? `<textarea class="hr-textarea" ${externalSystemOwned ? "readonly" : inputName}>${escapeHtml(cleanValue)}</textarea>`
            : `<input class="hr-input" type="${inputType}" ${externalSystemOwned ? "readonly" : inputName} value="${escapeHtml(invalidLegacy || invalidLegacyDate ? "" : dateField ? cleanValue.slice(0,10) : cleanValue)}" ${lastFour ? 'maxlength="4" pattern="[A-Za-z0-9]{4}" title="Enter the last four letters or digits" autocomplete="off"' : ""}${addressAttrs}>`
          }
          ${invalidLegacy || invalidLegacyDate ? '<small>Existing information is retained. Enter a new value to update it.</small>' : ""}
          ${name === "homeAddressStreet" ? '<span class="sf-address-results" role="listbox" aria-label="Address suggestions"></span><small>Address search powered by Mapbox. You can also enter an address manually.</small>' : ""}
          ${externalSystemOwned ? `<small style="color:var(--sap-text-muted)">${currentHrEmployeeTab === "compensation" ? "Controlled by Payroll." : "Controlled by MyRoster / scheduling."}</small>` : ""}
        </label>
      `;
    }

    function countryOptions(selected = "") {
      const value = String(selected || "").trim();
      if (!regionCountryOptions) {
        const names = new Intl.DisplayNames(["en"], { type:"region" });
        regionCountryOptions = [];
        for (let a=65;a<=90;a++) for (let b=65;b<=90;b++) {
          const code=String.fromCharCode(a,b), name=names.of(code);
          if (name && name !== code && code !== "ZZ") regionCountryOptions.push({code,name});
        }
        regionCountryOptions.sort((a,b)=>a.name.localeCompare(b.name));
      }
      const countries=regionCountryOptions;
      const match=countries.find(c=>c.name.toLowerCase()===value.toLowerCase() || c.code===value.toUpperCase());
      const legacy=value&&!match?`<option value="${escapeHtml(value)}" selected>${escapeHtml(value)}</option>`:"";
      return '<option value="">Select country</option>'+legacy+countries.map(c=>orgOption(c.name,c.name,match?.name||"")).join("");
    }

    function renderHrOrganization() {
      const c=orgCatalog(),audit=c.audit||[];
      const unassigned=portalState.hr.staff.filter(item=>!orgRecordRoleId(item)).length;
      return `
        ${renderHrKpis([
          ["Departments", c.departments.length, "Company units"],
          ["Bases", c.bases.length, "HQ, market and field bases"],
          ["Job roles", c.roles.length, "Job codes with reporting lines"],
          ["Unassigned", unassigned, "Employees who need an assignment"]
        ])}
        <div class="hr-workbench-grid one">
          <section class="hr-panel">
            <div class="hr-panel-header"><div><h2>Company Structure</h2><p>Live organization catalog used by Employee Central dropdowns and automatic access provisioning.</p></div><div class="hr-panel-actions"><button class="secondary-button" type="button" data-action="hr-org-refresh">Refresh structure</button></div></div>
            <div class="org-table-note">Each position has a job code, department, reporting role and default access. Available positions depend on the selected base.</div>
            <div class="hr-panel-body flush">${renderRecordTable(c.departments,[["Code",["code"]],["Department",["name"]],["Division",["division"]],["Footprint",["footprint"]]],{emptyTitle:"No departments",emptyMessage:"Apply the organization seed migration.",emptyIcon:"apps"})}</div>
          </section>
          <div class="hr-workbench-grid equal">
            <section class="hr-panel"><div class="hr-panel-header"><div><h2>Bases</h2><p>Selectable work locations</p></div></div><div class="hr-panel-body flush">${renderRecordTable(c.bases,[["Code",["code"]],["Base",["name"]],["Country",["country_code"]],["IATA",["airport_iata"]],["Type",["base_type"]]],{emptyTitle:"No bases",emptyMessage:"No bases loaded.",emptyIcon:"apps"})}</div></section>
            <section class="hr-panel"><div class="hr-panel-header"><div><h2>Permission Presets</h2><p>Available access bundles</p></div></div><div class="hr-panel-body flush">${renderRecordTable(c.permissionPresets,[["Preset",["preset_id"]],["Name",["name"]],["Permissions",r=>displayPortalValue(r.permission_keys)],["Manage",r=>r.can_manage?"Yes":"No"]],{emptyTitle:"No presets",emptyMessage:"No permission presets loaded.",emptyIcon:"lock"})}</div></section>
          </div>
          <section class="hr-panel"><div class="hr-panel-header"><div><h2>Job Codes & Reporting Lines</h2><p>${c.roles.length} positions</p></div></div><div class="hr-panel-body flush">${renderRecordTable(c.roles,[["Job Code",["job_code"]],["Job Title",["title"]],["Department",["department_code"]],["Level",["level"]],["Reports To",["reports_to_title"]],["Access Role",["default_access_role"]],["Preset",["permission_preset_id"]]],{emptyTitle:"No job roles",emptyMessage:"No positions loaded.",emptyIcon:"users"})}</div></section>
          <section class="hr-panel"><div class="hr-panel-header"><div><h2>Assignment Audit</h2><p>Latest organization changes</p></div></div><div class="hr-panel-body flush">${renderRecordTable(audit,[["Time",["created_at"]],["Action",["action"]],["Employee",["agent_user_id"]],["Reason",["reason"]]],{emptyTitle:"No assignment changes",emptyMessage:"Assignment changes appear here after they are saved.",emptyIcon:"task"})}</div></section>
        </div>
      `;
    }

    function recruitingCandidateId(candidate = {}) {
      return String(candidate.id || candidate._id || candidate.candidateId || candidate.applicantId || candidate.email || "");
    }

    function recruitingJobId(job = {}) {
      return String(job.id || job._id || job.jobPostingId || job.positionId || job.requisitionId || "");
    }

    function selectedRecruitingCandidate() {
      const rows = portalState.hr.recruiting.candidates || [];
      return hrSelectedCandidateId ? rows.find(candidate => recruitingCandidateId(candidate) === String(hrSelectedCandidateId)) || null : rows[0] || null;
    }

    function selectedRecruitingJob() {
      const rows = portalState.hr.recruiting.jobPostings || [];
      return hrSelectedJobId?rows.find(job=>recruitingJobId(job)===String(hrSelectedJobId))||null:null;
    }

    function careerRowsForCandidate(rows = [], candidate = selectedRecruitingCandidate()) {
      const id = recruitingCandidateId(candidate || {});
      const applicantId = String(candidate?.applicantId || candidate?.applicant_id || candidate?.candidateId || candidate?.id || "");
      if (!id && !applicantId) return [];
      return rows.filter(row => {
        const value = String(row.candidateId || row.candidate_id || row.applicantId || row.applicant_id || "");
        return !!value && (value === id || value === applicantId);
      });
    }

    function renderHrRecruiting() {
      if (!hasRecruitingAccess()) {
        return `
          <section class="hr-panel">
            <div class="hr-empty">
              <div>
                <strong>Recruiting access required</strong>
                <span>Your current SuccessFactors role does not include the Recruiting module.</span>
              </div>
            </div>
          </section>
        `;
      }

      const recruiting = portalState.hr.recruiting;
      const tabs = [
        ["dashboard", "Recruiting home"], ["pool","Talent pool"],
        ["pipeline", "Pipeline"],
        ["candidates", "Applicants"],
        ["candidate", "Candidate Profile"],
        ["history", "5-Year History"],
        ["documents", "Documents"],
        ["offers", "Offers"],
        ["jobs", "Job Postings"],
        ["posting", "Posting Studio"],
        ["interviews", "Interviews & Tests"],
        ["vetting", "SRA Vetting"],
        ["training", "DGR & Training"],
        ["onboarding", "Onboarding"],
        ["integrations", "Integrations"],
        ["mailbox", "Mailbox & Codes"],
        ["settings", "Settings"],
        ["audit", "Audit Trail"]
      ];

      let content = "";
      const groups=[
        ["Home",["dashboard"]],
        ["Requisitions",["jobs","posting"]],
        ["Applicants",["pipeline","candidates","pool","candidate","history","documents"]],
        ["Interviews",["interviews","vetting"]],
        ["Offers",["offers"]],
        ["Onboarding",["onboarding","training"]],
        ["Administration",["integrations","mailbox","settings","audit"]]
      ];
      const selectedGroup=groups.find(([,ids])=>ids.includes(currentRecruitingView))||groups[1];
      if(currentRecruitingView==="offers"){
        const candidates=recruiting.candidates.filter(c=>!/rejected|withdrawn|archived/i.test(c.status||""));
        content=`<div class="ec se-stack"><h3>Candidate offers</h3>
          <p>Open a candidate to review offer details, approvals and hiring actions.</p>
          <div class="se-panel se-list">${candidates.map(c=>`<button type="button" data-action="rf-profile" data-id="${escapeHtml(recruitingCandidateId(c))}">${escapeHtml(recordName(c))} · ${escapeHtml(c.status||"")}</button>`).join("")||"No matching applicants."}</div></div>`;
      }
      else if (currentRecruitingView === "pipeline") content = renderRecruitingPipeline(recruiting);
      else if(currentRecruitingView==="pool")content='<p class="hr-note">Applicants who opted in to future opportunities.</p>'+renderRecruitingCandidates({...recruiting,candidates:recruiting.candidates.filter(c=>c.payload?.talentPoolConsentAt&&!/withdrawn|hired/i.test(c.status))});
      else if (currentRecruitingView === "candidates") content = renderRecruitingCandidates(recruiting);
      else if (currentRecruitingView === "candidate") content = renderRecruitingCandidateProfile(recruiting);
      else if (currentRecruitingView === "history") content = renderRecruitingHistory(recruiting);
      else if (currentRecruitingView === "documents") content = renderRecruitingDocuments(recruiting);
      else if (currentRecruitingView === "jobs") content = renderRecruitingJobs(recruiting);
      else if (currentRecruitingView === "posting") content = renderRecruitingPostingStudio(recruiting);
      else if (currentRecruitingView === "interviews") content = renderRecruitingInterviews(recruiting);
      else if (currentRecruitingView === "vetting") content = renderRecruitingVetting(recruiting);
      else if (currentRecruitingView === "training") content = renderRecruitingTraining(recruiting);
      else if (currentRecruitingView === "onboarding") content = renderRecruitingOnboarding(recruiting);
      else if (currentRecruitingView === "integrations") content = renderRecruitingIntegrations(recruiting);
      else if (currentRecruitingView === "mailbox") content = renderRecruitingMailbox(recruiting);
      else if (currentRecruitingView === "settings") content = renderRecruitingSettings(recruiting);
      else if (currentRecruitingView === "audit") content = renderRecruitingAudit(recruiting);
      else content = renderRecruitingDashboard(recruiting);

      return `
        <section class="hr-panel">
          <div class="hr-panel-header">
            <div>
              <h2>Recruiting & Onboarding</h2>
              <p>ATS, candidate history, SRA vetting, documents, interviews, training, onboarding, mailbox, integrations, and audit.</p>
            </div>
            <div class="hr-panel-actions">
              <span class="status-badge success">${icon("lock", 13)} Role controlled</span>
              <button class="secondary-button" type="button" data-action="careers-refresh">${icon("clock", 15)} Refresh</button>
              <button class="primary-button" type="button" data-action="careers-new-candidate">${icon("plus", 15)} Add candidate</button>
            </div>
          </div>
          <div class="hr-panel-body">
            <div class="hr-subtabs">
              ${groups.map(group=>`<button type="button" class="hr-subtab ${group===selectedGroup?"active":""}" data-action="recruiting-tab" data-view="${group[1][0]}">${group[0]}</button>`).join("")}
            </div>
            <div class="hr-subtabs" ${selectedGroup[1].length===1?"hidden":""}>
              ${tabs.filter(([key])=>selectedGroup[1].includes(key)).map(([id, label]) => `<button class="hr-subtab ${currentRecruitingView === id ? "active" : ""}" type="button" data-action="recruiting-tab" data-view="${id}">${escapeHtml(label)}</button>`).join("")}
            </div>
            ${content}
          </div>
        </section>
      `;
    }

    function jobOf(c){
      return portalState.hr.recruiting.jobPostings.find(j=>j.position_id&&j.position_id===c.position_id);
    }
    function journey(c){
      const q=c.payload?.applicationRequisition||jobOf(c)?.payload?.requisition;
      return RECRUITING_STAGES.filter(([key])=>!q||!["sra","dgr"].includes(key)||q.checks?.includes(key.toUpperCase())||c.status?.toLowerCase()===key);
    }
    function rfNext(c){
      if(c.payload?.recruitingOffer&&!canManageHrRecords())return "";
      const stage=(c.status||"applied").toLowerCase(),steps=journey(c);
      if(["rejected","withdrawn","hired"].includes(stage)||c.payload?.offerReview&&!c.payload.recruitingOffer)return "";
      const next=steps[steps.findIndex(([k])=>k===stage)+1];
      if(!next)return "";
      if(next[0]==="hired"&&c.payload?.recruitingOffer){
        const packet=portalState.hr.recruiting.documentPackets.find(p=>p.packet_id===c.payload.recruitingOffer.packetId);
        const doc=portalState.hr.recruiting.documents.find(d=>d.document_id===c.payload.recruitingOffer.documentId);
        if(["NOT_APPROVED","REJECTED"].includes(doc?.verification_status))return "<span>Offer declined</span>";
        if(packet?.status!=="COMPLETED"||!["ACKNOWLEDGED","VERIFIED"].includes(doc?.verification_status))return "<span>Awaiting signed acceptance</span>";
      }
      return `<button class="primary-button" type="button" data-action="careers-move-stage" data-id="${escapeHtml(c.id)}" data-stage="${next[0]}">${next[0]==="offer"?"Prepare offer":"Move to "+escapeHtml(next[1])}</button>`;
    }
    function offerStatus(c){
      const review=c.payload?.offerReview,issued=c.payload?.recruitingOffer;
      if(!canManageHrRecords())return "";
      if(issued){
        const pkt=portalState.hr.recruiting.documentPackets.find(p=>p.packet_id===issued.packetId);
        const doc=portalState.hr.recruiting.documents.find(d=>d.document_id===issued.documentId);
        const decision=doc?.verification_status;
        return `<p>Offer · ${escapeHtml(["NOT_APPROVED","REJECTED"].includes(decision)?"Declined":decision==="ACKNOWLEDGED"?"Signed":pkt?.status||"Review documents")} · deadline ${escapeHtml(issued.acceptanceDeadline)}</p>`;
      }
      if(!review)return c.payload?.offerReturn?`<p>Returned · ${escapeHtml(c.payload.offerReturn.reason)}</p>`:"";
      return `<section class="rf-box"><h3>Review proposed terms</h3>
        <p>${escapeHtml(review.pay)} · Accept by ${escapeHtml(review.deadline)} · Start ${escapeHtml(review.startDate)} · ${escapeHtml(review.source||"HR text")}</p>
        <details><summary>Exact offer text</summary><div class="rf-copy">${escapeHtml(review.body)}</div></details>
        ${rfAction("reviewOffer","Review and approve",c.id,true)} ${rfAction("returnOffer","Return for changes",c.id)}</section>`;
    }
    function renderRecruitingDashboard(r){
      const now=Date.now(),actions=[],upcoming=[];
      if(canCheckRecruiting()){
        const report=readinessReport(r);
        if(report.needsReview)actions.push(rfAction("readiness",report.summary));
      }
      for(const j of r.jobPostings)if(j.status==="REVIEW")actions.push(rfAction("job","Review requisition · "+j.title,j.id));
      for(const c of r.candidates){
        const name=recordName(c),status=String(c.status||"").toLowerCase();
        if(c.payload?.offerReview&&!c.payload.recruitingOffer)actions.push(rfAction("profile","Review offer · "+name,c.id));
        if(status==="applied")actions.push(rfAction("profile","Screen · "+name+" · "+(c.payload?.positionTitle||c.position_id||""),c.id));
        if(status!=="hired")continue;
        const tasks=careerRowsForCandidate(r.onboardingTasks,c);
        const due=tasks.filter(t=>Date.parse(t.due_at)<now&&!/complete|done|cancel/i.test(t.status));
        if(!tasks.some(t=>t.payload?.systemRequired))actions.unshift(rfAction("plan","Prepare missing plan · "+name,c.id));
        else if(due.length)actions.unshift(rfAction("plan",due.length+" overdue · "+name,c.id));
        const event=c.payload?.staffOnboarding?.hireAutomation;
        if(event&&event.state!=="accepted")actions.push(rfAction("profile","Review hire notification · "+name,c.id));
      }
      for(const i of [...r.interviews].sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at))){
        if(i.status!=="SCHEDULED")continue;
        const c=r.candidates.find(c=>c.id===i.candidate_id);
        if(!c||/rejected|withdrawn|hired/i.test(c.status))continue;
        const reschedule=i.payload?.response?.status==="RESCHEDULE",past=Date.parse(i.scheduled_at)<now;
        (reschedule||past?actions:upcoming).push(rfAction("interview",[reschedule?"New time requested":past?"Record outcome":"Interview",recordName(c),localMinute(i.scheduled_at).replace("T"," ")].join(" · "),i.id));
      }
      const pending=r.mailboxMessages.filter(m=>m.payload?.notice&&m.payload.delivery!=="accepted");
      if(pending.length)actions.push(rfAction("mail",pending.length+" notifications to check"));
      return `<div class="hr-workbench-grid equal">
        <section class="rf-box"><h3>Needs attention</h3><div class="rf-queue">${actions.join("")||"No items in the current queue."}</div></section>
        <section class="rf-box"><h3>Upcoming interviews</h3><p>${escapeHtml(Intl.DateTimeFormat().resolvedOptions().timeZone)}</p><div class="rf-queue">${upcoming.join("")||"No upcoming interviews."}</div></section>
      </div>`;
    }
    function rfApplicantContext(c,r){
      const related=c.candidate_profile_id?r.candidates.filter(other=>other.candidate_profile_id===c.candidate_profile_id):[c];
      return `<section class="rf-box">${offerStatus(c)}
        <p>${escapeHtml(c.payload?.motivation||"")}</p>
        <h3>Application history</h3><div class="hr-action-row">${related.map(a=>rfAction("profile",[a.payload?.positionTitle||a.position_id||a.applicant_id,a.status].join(" · "),a.id)).join("")}</div>
        ${/^hired$/i.test(c.status)?rfAction("plan","View onboarding",c.id):!/withdrawn|rejected/i.test(c.status)?rfAction("schedule","Schedule interview",c.id):""}
        ${!/(hired|withdrawn|rejected|offer)/i.test(c.status)&&!c.payload?.offerReview?rfAction("reject","Decline application",c.id):""}
      </section>`;
    }
    function rfHandover(c,r){
      if(!c||!canManageHrRecords()||!/^hired$/i.test(c.status))return "";
      const staff=c.payload?.staffOnboarding||{},q=staff.requisition||{},offer=c.payload?.offerReview||{};
      const tasks=careerRowsForCandidate(r.onboardingTasks,c);
      const open=tasks.filter(t=>!/^(complete|completed|done|cancelled|canceled|archived)$/i.test(t.status));
      const reporting=portalState.hr.staff.find(x=>hrRecordId(x)===q.manager);
      return `<section class="rf-box"><h3>First day · ${escapeHtml(recordName(c))}</h3>
        <p>${escapeHtml([staff.skId,q.base,q.role,reporting&&recordName(reporting),offer.startDate].filter(Boolean).join(" · "))}</p>
        <p>${!tasks.length?"Prepare an onboarding plan.":open.length?open.length+" outstanding checks":"Checklist complete. Verify assignment and access release."}</p>
        ${rfAction("employee","Review Employee Central assignment",c.id)}
        <details><summary>Payroll handover</summary><p>${escapeHtml([staff.skId,offer.pay||staff.offerDetails?.base_pay,q.payrollRegion,q.terms,offer.startDate].filter(Boolean).join(" · ")||"Verify signed terms before handover.")}</p>
          <p>Confirm the pay profile in Payroll, then record its review reference in the Payroll check.</p></details>
        <div class="rf-queue">${tasks.map(t=>rfAction("task",[t.payload?.team||"Recruiting",t.task_name,t.status,t.due_at?.slice(0,10)].filter(Boolean).join(" · "),t.id)).join("")}</div></section>`;
    }

    function renderRecruitingPipeline(recruiting) {
      return `
        <div class="hr-pipeline">
          ${RECRUITING_STAGES.map(([stage, label]) => {
            const candidates = recruiting.candidates.filter(candidate => {
              const value = String(firstRecordValue(candidate, ["stage", "status", "candidateStage"], "applied")).toLowerCase();
              return value === stage || slugify(value, "") === stage;
            });
            return `
              <section class="hr-pipeline-column">
                <h3><span>${escapeHtml(label)}</span><span>${candidates.length}</span></h3>
                ${candidates.map(candidate => `
                  <article class="hr-pipeline-card" tabindex="0" data-action="careers-open-candidate" data-id="${escapeHtml(recruitingCandidateId(candidate))}">
                    <strong>${escapeHtml(recordName(candidate))}</strong>
                    <span>${escapeHtml(displayPortalValue(firstRecordValue(candidate, ["jobTitle", "positionApplied", "jobName", "vacancy"])))}</span>
                    <span>${escapeHtml(displayPortalValue(firstRecordValue(candidate, ["location", "base", "station"])))}</span>
                  </article>
                `).join("") || '<div class="search-empty">No candidates</div>'}
              </section>
            `;
          }).join("")}
        </div>
      `;
    }

    function renderRecruitingCandidates(recruiting) {
      return `<label class="hr-field">Search applicants<input class="hr-input" type="search" id="rfSearch" placeholder="Name, vacancy, email or stage"></label><div id="rfMatches">`+rfCandidateRows(recruiting.candidates)+"</div>";
    }
    function rfCandidateRows(candidates){
      return renderRecordTable(candidates, [
        ["Candidate", recordName],
        ["Applied for", ["positionApplied", "jobTitle", "jobName", "positionId"]],
        ["Stage", ["stage", "status"], "status"],
        ["Email", ["email"]],
        ["Phone", ["phone"]],
        ["Updated", ["updatedAt", "updated_at", "createdAt"]]
      ], {
        action: "careers-open-candidate",
        id: recruitingCandidateId,
        emptyTitle: "No candidates",
        emptyMessage: "No recruiting candidate records were returned.",
        emptyIcon: "profile"
      });
    }

    function renderRecruitingCandidateProfile(recruiting) {
      const candidate = selectedRecruitingCandidate();
      if (!candidate) {
        return `<div class="hr-empty"><div><strong>No candidate selected</strong><span>Select an applicant or create a new candidate.</span><div style="margin-top:12px"><button class="primary-button" type="button" data-action="careers-new-candidate">Add candidate</button></div></div></div>`;
      }
      const id = recruitingCandidateId(candidate);
      const stage = String(firstRecordValue(candidate, ["stage", "status"], "applied")).toLowerCase();

      const hireEvent = candidate.payload?.staffOnboarding?.hireAutomation;
      const canRetryHire = canManageHrRecords() && stage === "hired" && hireEvent?.eventId && hireEvent.state !== "accepted";
      const fields = Object.entries(candidate)
        .filter(([key, value]) => !/password|secret|token|credential|wix.?member|^member_?id$|^contact_?id$|^_?id$/i.test(key) && (value === null || typeof value !== "object"))
        .slice(0, 24);
      return `
        <div class="hr-object-header">
          <div class="hr-object-avatar">${escapeHtml((recordName(candidate).match(/\b\w/g) || ["C"]).slice(0,2).join("").toUpperCase())}</div>
          <div class="hr-object-copy">
            <h2>${escapeHtml(recordName(candidate))}</h2>
            <p>${escapeHtml(displayPortalValue(firstRecordValue(candidate, ["positionApplied", "jobTitle", "positionId"])))} · ${escapeHtml(displayPortalValue(firstRecordValue(candidate, ["stage", "status"])))}</p>
          </div>
          <div class="hr-object-actions hr-action-row">
            <button class="secondary-button" type="button" data-action="careers-history" data-id="${escapeHtml(id)}">5-Year History</button>
            <button class="secondary-button" type="button" data-action="careers-documents" data-id="${escapeHtml(id)}">Documents</button>
            <button class="secondary-button" type="button" data-action="careers-open-cv" data-id="${escapeHtml(id)}">CV</button>
            <button class="secondary-button" type="button" data-action="careers-open-cover" data-id="${escapeHtml(id)}">Cover letter</button>
            ${canManageHrRecords()&&!candidate.payload?.offerReview&&!candidate.payload?.recruitingOffer&&!/hired|rejected|withdrawn/i.test(stage) ? `<button class="secondary-button" type="button" data-action="careers-prepare-offer" data-id="${escapeHtml(id)}">New York offer editor</button><button class="secondary-button" type="button" data-action="careers-approved-offer" data-id="${escapeHtml(id)}">Local employment offer</button>` : ""}
            ${canRetryHire ? `<button class="secondary-button" type="button" data-action="careers-retry-hire-automation" data-id="${escapeHtml(id)}">Retry hire automation</button>` : ""}
            <button class="secondary-button" type="button" data-action="careers-start-sra" data-id="${escapeHtml(id)}">Start SRA</button>
            ${rfNext(candidate)}

          </div>
        </div>
        <section class="hr-panel" style="box-shadow:none">
          ${rfApplicantContext(candidate,recruiting)}
          <div class="hr-panel-header"><div><h3>Candidate Record</h3><p>Candidate information</p></div></div>
          <div class="hr-panel-body">
            <div class="detail-grid">
              ${fields.map(([key, value]) => `
                <div class="detail-field">
                  <span>${escapeHtml(key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/\b\w/g, char => char.toUpperCase()))}</span>
                  <strong>${escapeHtml(displayPortalValue(value))}</strong>
                </div>
              `).join("")}
            </div>
          </div>
        </section>
      `;
    }

    function renderRecruitingHistory(recruiting) {
      const candidate = selectedRecruitingCandidate();
      const history = careerRowsForCandidate(recruiting.historySegments, candidate);
      const gaps = careerRowsForCandidate(recruiting.historyGaps, candidate);
      const candidateId = recruitingCandidateId(candidate || {});
      return `
        <div class="hr-workbench-grid equal">
          <section class="hr-panel" style="box-shadow:none">
            <div class="hr-panel-header">
              <div><h3>5-Year History</h3><p>${candidate ? escapeHtml(recordName(candidate)) : "Select a candidate"}</p></div>
              <div class="hr-panel-actions">
                <button class="secondary-button" type="button" data-action="careers-new-history" ${candidateId ? "" : "disabled"}>Add segment</button>
                <button class="primary-button" type="button" data-action="careers-detect-gaps" data-id="${escapeHtml(candidateId)}" ${candidateId ? "" : "disabled"}>Detect gaps</button>
              </div>
            </div>
            <div class="hr-panel-body flush">
              ${renderRecordTable(history, [
                ["Employer / Activity", ["employer", "organization", "title"]],
                ["Role", ["role", "position", "reason"]],
                ["Start", ["startDate", "start_date"]],
                ["End", ["endDate", "end_date"]],
                ["Verification", ["verificationStatus", "status"], "status"]
              ], {
                action: "careers-verify-history",
                id: record => String(record.historySegmentId || record.segmentId || record.id || record._id || ""),
                emptyTitle: "No history segments",
                emptyMessage: "No 5-year history segments were returned.",
                emptyIcon: "clock"
              })}
            </div>
          </section>
          <section class="hr-panel" style="box-shadow:none">
            <div class="hr-panel-header"><div><h3>Detected Gaps</h3><p>${gaps.length} record${gaps.length === 1 ? "" : "s"}</p></div></div>
            <div class="hr-panel-body">
              ${gaps.length ? gaps.map(gap => `
                <div class="hr-note ${/open|pending/i.test(String(gap.status || "open")) ? "warning" : ""}" style="margin-bottom:8px">
                  <strong>${escapeHtml(displayPortalValue(gap.startDate || gap.start_date))} → ${escapeHtml(displayPortalValue(gap.endDate || gap.end_date))}</strong><br>
                  ${escapeHtml(displayPortalValue(gap.gapDays || gap.gap_days))} days · ${escapeHtml(displayPortalValue(gap.status || "OPEN"))}
                  <div style="margin-top:8px"><button class="secondary-button" type="button" data-action="careers-resolve-gap" data-id="${escapeHtml(String(gap.gapId || gap.id || gap._id || ""))}">Resolve gap</button></div>
                </div>
              `).join("") : `<div class="hr-empty"><div><strong>No open gaps</strong><span>Run gap detection for the selected candidate.</span></div></div>`}
            </div>
          </section>
        </div>
      `;
    }

    function renderRecruitingDocuments(recruiting) {
      const candidate = selectedRecruitingCandidate();
      const candidateId = recruitingCandidateId(candidate || {});
      const belongs=row=>!!(row.candidate_id||row.candidateId);
      const documents = candidate?careerRowsForCandidate(recruiting.documents, candidate).filter(belongs):[];
      const packets = candidate?careerRowsForCandidate(recruiting.documentPackets, candidate).filter(belongs):[];
      return `
        <div class="hr-workbench-grid equal">
          <section class="hr-panel" style="box-shadow:none">
            <div class="hr-panel-header">
              <div><h3>Document Registry</h3><p>${candidate ? escapeHtml(recordName(candidate)) : "Select a candidate"}</p></div>
              <div class="hr-panel-actions">
                <button class="secondary-button" type="button" data-action="careers-request-document" data-id="${escapeHtml(candidateId)}" ${candidateId ? "" : "disabled"}>Request document</button>
                <button class="primary-button" type="button" data-action="careers-create-packet" data-id="${escapeHtml(candidateId)}" ${candidateId ? "" : "disabled"}>Create packet</button>
              </div>
            </div>
            <div class="hr-panel-body flush">
              ${renderRecordTable(documents, [
                ["Document", ["title", "documentType", "document_type"]],
                ["ID", ["document_id","documentId","id"]],
                ["Status", ["verification_status","verificationStatus","status"], "status"],
                ["File", record => record.hasFile ? "Available" : "—"]
              ], {
                action: "careers-verify-document",
                id: record => String(record.documentId || record.id || record._id || ""),
                emptyTitle: "No documents",
                emptyMessage: "No candidate documents were returned.",
                emptyIcon: "document"
              })}
            </div>
          </section>
          <section class="hr-panel" style="box-shadow:none">
            <div class="hr-panel-header"><div><h3>Document Packets</h3><p>${packets.length} packet${packets.length === 1 ? "" : "s"}</p></div></div>
            <div class="hr-panel-body">
              ${packets.length ? packets.map(packet => {
                const packetId = String(packet.id || packet.packetId || packet._id || "");
                return `
                  <div class="hr-note" style="margin-bottom:8px">
                    <strong>${escapeHtml(packet.title || packet.packet_id || "Document packet")}</strong><br>
                    ${escapeHtml(displayPortalValue(packet.email))} · ${escapeHtml(displayPortalValue(packet.status))}
                    <div class="hr-action-row" style="justify-content:flex-start;margin-top:8px">
                      <button class="secondary-button" type="button" data-action="careers-open-execution" data-id="${escapeHtml(packetId)}">Review packet</button>
                      ${packet.canResend?`<button class="secondary-button" type="button" data-action="careers-resend-packet" data-id="${escapeHtml(packetId)}">Request resend</button>`:""}
                    </div>
                  </div>
                `;
              }).join("") : `<div class="hr-empty"><div><strong>No packets</strong><span>No document packets were returned.</span></div></div>`}
            </div>
          </section>
        </div>
      `;
    }

    function renderRecruitingJobs(recruiting) {
      return `
        <div class="hr-action-row" style="margin-bottom:12px">
          <button class="primary-button" type="button" data-action="careers-new-job">${icon("plus", 15)} New job posting</button>
        </div>
        ${renderRecordTable(recruiting.jobPostings, [
          ["Job", ["title", "jobTitle", "name"]],
          ["Reference", ["positionId", "jobPostingId", "requisitionId", "id"]],
          ["Location", ["location", "station", "base"]],
          ["Department", ["department", "businessUnit"]],
          ["Status", ["status", "state"], "status"],
          ["Closing date", ["closingDate", "closeDate", "expiresAt"]]
        ], {
          action: "careers-open-job",
          id: recruitingJobId,
          emptyTitle: "No job postings",
          emptyMessage: "No vacancy records were returned.",
          emptyIcon: "task"
        })}
      `;
    }

    function rfField(name,label,value="",type="text",attrs=""){
      const control=type==="textarea"?`<textarea class="hr-textarea" name="${name}" ${attrs}>${escapeHtml(value||"")}</textarea>`:
        `<input class="hr-input" type="${type}" name="${name}" value="${escapeHtml(String(value??""))}" ${attrs}>`;
      return `<label class="hr-field ${type==="textarea"?"wide":""}"><span>${escapeHtml(label)}</span>${control}</label>`;
    }
    function rfSelect(name,label,value,choices){
      return `<label class="hr-field"><span>${escapeHtml(label)}</span><select class="hr-select" name="${name}">
        ${choices.map(([v,l])=>orgOption(l,v,value)).join("")}</select></label>`;
    }
    const rfAction=(a,l,id="",primary=false)=>`<button class="${primary?"primary":"secondary"}-button" type="button" data-action="rf-${a}" data-id="${escapeHtml(String(id))}">${escapeHtml(l)}</button>`;
    function localMinute(iso){
      if(!iso||!Number.isFinite(Date.parse(iso)))return "";
      const d=new Date(iso);
      return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
    }
    function rfManagerOptions(role,base){
      const people=role?.reports_to_role_id?orgManagerCandidates(role,base):portalState.hr.staff.filter(c=>c.active!==false);
      return [["","Select manager"],...people.map(c=>[hrRecordId(c),recordName(c)+" · "+(c.skId||c.jobTitle||"")])];
    }
    function renderRecruitingPostingStudio(recruiting) {
      const job=selectedRecruitingJob()||{},p=job.payload||{},q=p.requisition||{},revision=job.updated_at||"";
      const review=p.status==="REVIEW",locked=review||job.active===true;
      const roles=orgRolesForBase(q.base),role=roles.find(r=>r.role_id===q.role);
      const bases=orgCatalog().bases.filter(b=>b.active!==false);
      const tz=Intl.DateTimeFormat().resolvedOptions().timeZone;
      const languages={sv:"Svenska",no:"Norsk",da:"Dansk",fi:"Suomi"};
      const managerOptions=rfManagerOptions(role,q.base);
      if(q.manager&&!managerOptions.some(([id])=>id===q.manager))managerOptions.push([q.manager,"Manager unavailable · refresh directory"]);
      return `<section class="hr-panel rf-studio"><div class="hr-panel-header"><div>
        <h3>${job.id?escapeHtml(job.title):"New requisition"}</h3>
        <p>${escapeHtml([job.position_id,job.status||"DRAFT",q.country,q.region].filter(Boolean).join(" · "))}</p></div>
        ${rfAction("preview","Preview listing")}</div><div class="hr-panel-body">
        ${p.review?.reason?`<p class="hr-note">Requested changes · ${escapeHtml(p.review.reason)}</p>`:""}
        <form id="careerJobForm">
          <input type="hidden" name="id" value="${escapeHtml(job.id||"")}">
          <input type="hidden" name="revision" value="${escapeHtml(revision)}">
          <fieldset ${locked?"disabled":""}>
            <legend>Hiring request · internal</legend>
            <div class="hr-form-grid three">
            ${rfSelect("base","Operational base",q.base,[["","Select base"],...bases.map(b=>[b.code,b.code+" · "+b.name])])}
            ${rfSelect("role","Position",q.role,[["","Select position"],...roles.map(r=>[r.role_id,r.title])])}
            ${rfSelect("manager","Hiring manager",q.manager,managerOptions)}
            ${rfField("headcount","Openings",q.headcount||1,"number",'min="1" max="10000"')}
            ${rfField("budget","Approved budget / cost centre",q.budget)}
            ${rfField("terms","Employment terms",q.terms,"textarea",'maxlength="1000"')}
            </div>
            <p>Role checks in addition to local employment requirements</p>
            <div class="hr-action-row">${Object.entries({SRA:"SRA clearance",DGR:"DGR",UNIFORM:"Uniform",DRIVING:"Driving",TRAINING:"Role training"}).map(([k,l])=>`<label><input name="${k}" type="checkbox" ${q.checks?.includes(k)?"checked":""}> ${l}</label>`).join("")}</div>
          </fieldset>
          <fieldset ${locked?"disabled":""}><legend>Public listing</legend>
            <div class="hr-form-grid three">
              ${rfField("title","Job title",job.title,"text",'required maxlength="180"')}
              ${rfField("department","Department",job.department)}
              ${rfField("location","Location",job.location)}
              ${rfField("employmentType","Employment type",job.employment_type??job.employmentType)}
              ${rfField("salaryRange","Salary range with currency",job.salary_range??job.salaryRange)}
              ${rfField("publishAt","Publish after approval · "+tz,localMinute(p.publishAt),"datetime-local")}
              ${rfField("deadline","Closing day · UTC",p.deadline||p.applicationDeadline,"date")}
              ${rfField("description","English description",job.description,"textarea",'maxlength="5000"')}
            </div>
            ${Object.entries(languages).map(([code,label])=>`<details><summary>${label} · ${p.translations?.[code]?"translated":"English fallback"}</summary>
              ${rfField(code+"Title","Title",p.translations?.[code]?.title)}
              ${rfField(code+"Description","Description",p.translations?.[code]?.description,"textarea",'maxlength="5000"')}</details>`).join("")}
          </fieldset>
          <div class="hr-action-row">
            ${locked?"":'<button type="submit" class="secondary-button">Save draft</button><button type="submit" value="SUBMIT" class="primary-button">Submit for approval</button>'}
            ${review&&canManageHrRecords()?rfAction("approve","Approve and publish",job.id,true)+rfAction("return","Return for changes",job.id):""}
            ${job.active?rfAction("close","Close vacancy",job.id):""}
            ${job.id?'<button type="button" data-action="careers-duplicate-job" class="secondary-button">Duplicate as draft</button>':""}
          </div>
        </form></div></section>`;
    }

    function openInterview(i={}){
      const p=i.payload||{},c=portalState.hr.recruiting.candidates.find(x=>x.id===(i.candidate_id||hrSelectedCandidateId));
      if(!c)return showToast("Choose a candidate","Open a candidate profile before scheduling an interview.","warning");
      const tz=Intl.DateTimeFormat().resolvedOptions().timeZone;
      const scores=[["","Not scored"],...[1,2,3,4,5].map(n=>[n,n+" / 5"])];
      openDialog({id:"interview-editor",title:"Interview · "+recordName(c),subtitle:"Times shown in "+tz,
        body:`<form id="careerInterviewForm">
          <input type="hidden" name="id" value="${escapeHtml(i.id||"")}"><input type="hidden" name="revision" value="${escapeHtml(i.updated_at||"")}">
          <input type="hidden" name="candidateId" value="${escapeHtml(c.id)}">
          <input type="hidden" name="timeZone" value="${escapeHtml(tz)}">
          <p>${escapeHtml([p.response?.status,p.response?.availability].filter(Boolean).join(" · "))}</p>
          <div class="hr-form-grid">
            ${rfField("interviewType","Type",i.interview_type||"Interview")}
            ${rfSelect("status","Status",i.status||"SCHEDULED",[["SCHEDULED","Scheduled"],["COMPLETED","Completed"],["CANCELLED","Cancelled"]])}
            ${rfField("scheduledAt","Start · "+tz,localMinute(i.scheduled_at),"datetime-local","required")}
            ${rfField("duration","Duration in minutes",p.duration||45,"number",'min="10" max="480" required')}
            ${rfField("place","Address or meeting URL",p.place,"text","required")}
            ${rfField("panel","Panel · internal",p.panel,"text","required")}
          </div>
          <h3>Private assessment</h3>
          <div class="hr-form-grid three">
            ${rfSelect("experience","Experience",p.scorecard?.experience,scores)}
            ${rfSelect("communication","Communication",p.scorecard?.communication,scores)}
            ${rfSelect("roleFit","Role fit",p.scorecard?.roleFit,scores)}
            ${rfSelect("decision","Recommendation",p.decision,[["","Pending"],["ADVANCE","Advance"],["HOLD","Hold"],["DECLINE","Decline"]])}
            ${rfField("notes","Feedback and supporting examples",p.notes,"textarea",'maxlength="4000"')}
          </div><p>Scheduling or changing the meeting sends an applicant invitation. Scores and feedback remain internal.</p></form>`,
        footer:'<button type="button" class="ghost-button" data-action="close-dialog">Cancel</button><button type="submit" form="careerInterviewForm" class="primary-button">Save interview</button>'});
    }
    function renderRecruitingInterviews(r) {
      return `<div class="hr-action-row">${rfSelect("person","Candidate",hrSelectedCandidateId,[["","Select applicant"],...r.candidates.filter(c=>!/hired|rejected|withdrawn/i.test(c.status)).map(c=>[c.id,recordName(c)+" · "+(c.payload?.positionTitle||c.applicant_id||"")])])}
        ${rfAction("interview","Schedule interview","",true)}</div>
        <div class="rf-queue">${r.interviews.filter(i=>!hrSelectedCandidateId||i.candidate_id===hrSelectedCandidateId).map(i=>{
          const c=r.candidates.find(x=>x.id===i.candidate_id),p=i.payload||{};
          return rfAction("interview",[localMinute(i.scheduled_at).replace("T"," "),recordName(c||{}),i.status,p.response?.status,p.decision].filter(Boolean).join(" · "),i.id);
        }).join("")||"No matching interviews."}</div>`;
    }

    function renderRecruitingVetting(recruiting) {
      const candidate = selectedRecruitingCandidate();
      const candidateId = recruitingCandidateId(candidate || {});
      return `
        <div class="hr-action-row" style="margin-bottom:12px">
          <button class="primary-button" type="button" data-action="careers-start-sra" data-id="${escapeHtml(candidateId)}" ${candidateId ? "" : "disabled"}>Start SRA vetting for selected candidate</button>
        </div>
        ${renderRecruitingRecords("SRA Vetting Cases", recruiting.vettingCases, "lock")}
      `;
    }

    function renderRecruitingTraining(recruiting) {
      return `
        <div class="hr-action-row" style="margin-bottom:12px">
          <button class="primary-button" type="button" data-action="careers-new-training" ${selectedRecruitingCandidate() ? "" : "disabled"}>Add training record</button>
        </div>
        ${renderRecruitingRecords("DGR & Training", recruiting.trainingRecords, "learning")}
      `;
    }

    function renderRecruitingOnboarding(recruiting) {
      const candidate = selectedRecruitingCandidate();
      if(!candidate&&hrSelectedCandidateId)return renderEmptyState("Candidate unavailable","Refresh Recruiting or select an applicant to view onboarding.","task");
      const canComplete = canManageHrRecords() && String(candidate?.status || "").toUpperCase() === "HIRED";
      return `
        <div class="hr-action-row" style="margin-bottom:12px">
          <label>Candidate <select class="hr-input" id="ecCandidate">${recruiting.candidates.map(c=>`<option value="${escapeHtml(recruitingCandidateId(c))}" ${c===candidate?"selected":""}>${escapeHtml(recordName(c))}</option>`).join("")}</select></label>
          <button class="primary-button" type="button" data-action="careers-new-onboarding" ${selectedRecruitingCandidate() ? "" : "disabled"}>Add onboarding task</button>
          ${canComplete ? '<button class="secondary-button" type="button" data-action="careers-prepare-onboarding">Prepare onboarding plan</button><button class="secondary-button" type="button" data-action="careers-complete-onboarding">Complete onboarding</button>' : ""}
        </div>
        ${canComplete?rfHandover(candidate,recruiting):renderRecruitingPanel("Onboarding Tasks",careerRowsForCandidate(recruiting.onboardingTasks,candidate))}
      `;
    }

    function canCheckRecruiting(){
      return hasRecruitingAccess()&&(canManageHrRecords()||getProfile()?.successFactorsAccess?.manageRecruiting===true);
    }
    const readinessGroups=[
      ["Candidate sign-in","Candidates need a working email route in their selected language.",[
        ["EMAIL_RECRUITING_ACCESS_EN","Access codes · English","Review the English access email and published automation."],
        ["EMAIL_RECRUITING_ACCESS_SV","Access codes · Swedish","Review the Swedish access email and published automation."],
        ["career_candidate_profiles","Verified profiles","Check the candidate identity deployment and profile columns."],
        ["career_applicant_accounts","Application links","Check candidate_profile_id and submission_key on applications."],
        ["career_applicant_access_codes","Code records","Check access to the code table."],
        ["career_applicant_sessions","Portal sessions","Check access to the session table."],
        ["career_mailbox_messages","Delivery records","Check the private mailbox columns and unique message key."],
        ["consume_career_applicant_code","Single-use codes","Verify the code verification function in Supabase and refresh the API schema."]
      ]],
      ["Applications and messages","Check CV privacy and each audience separately.",[
        ["private_assets","Private CV and signature storage","Confirm skandi-private-assets is private and accessible to the backend."],
        ["EMAIL_RECRUITING_APPLICATION_RECEIVED_EN","Receipts · English","Review the English application receipt automation."],
        ["EMAIL_RECRUITING_APPLICATION_RECEIVED_SV","Receipts · Swedish","Review the Swedish application receipt automation."],
        ["EMAIL_HIRING_APPLICATION_EN","Manager alerts","Check the active-manager audience, approved sender and English template."],
        ["HR_RECRUITING_NOTICE_TRIGGER_ID","Interview and offer notices","Check the recruiting notice trigger ID in Wix Secrets Manager."]
      ]],
      ["Offers and signatures","Check both functions before issuing an offer.",[
        ["issue_career_offer","Offer issuance","Check the offer deployment and the backend role."],
        ["record_career_document_decision","Signature and decision","Check the document decision deployment and the backend role."]
      ]],
      ["Hiring and employee setup","Check the hire notification, role mapping and Employee Central handoff.",[
        ["HR_HIRE_AUTOMATION_TRIGGER_ID","Hire notification","Check the hire automation trigger ID in Wix Secrets Manager."],
        ["WIX_STAFF_ROLE_IDS","Staff role mapping","Check SKANDI_STAFF and the separate role IDs for the jobs being filled."],
        ["employee_central_work","Employee Central work queue","Check the Employee Central deployment and table access."],
        ["apply_employee_central_assignment","Assignment changes","Check the assignment function and the backend role."]
      ]]
    ];
    const checkLabels={VERIFIED:"Route verified",PRESENT:"Setting present",PRIVATE:"Private",READABLE:"Readable",LISTED:"API listed",
      CHECK:"Review",NOT_CONFIGURED:"No active setting",UNVERIFIED:"Unverified"};
    const checkPassed=status=>["VERIFIED","PRESENT","PRIVATE","READABLE","LISTED"].includes(status);
    function readinessSource(key){
      if(key==="private_assets")return "skandi-private-assets";
      if(key.startsWith("EMAIL_"))return "SKANDI_"+key.replace(/_(EN|SV)$/,"");
      return /^(HR_|WIX_)/.test(key)?"SKANDI_"+key:key;
    }
    function readinessReport(r){
      const [latest,prior]=r.integrationSnapshots;
      const time=Date.parse(latest?.checked_at);
      const known=Number.isFinite(time)&&latest.payload?.version===2;
      const stale=known&&Date.now()-time>86400000;
      const checks=known?latest.payload.checks||{}:{};
      const previous=prior?.payload?.version===2?prior.payload.checks||{}:{};
      const issues=readinessGroups.flatMap(group=>group[2]).filter(([key])=>!checkPassed(checks[key])).length;
      const summary=!known?"Run recruiting readiness checks":stale?"Recheck recruiting · last check over 24 hours ago":
        issues?"Recruiting readiness · "+issues+" to review":"Configuration checked";
      return {checks,previous,known,stale,issues,summary,needsReview:!known||stale||issues>0,
        when:known?new Date(time).toLocaleString():"No current check"};
    }
    function finishReadinessCheck(){
      clearTimeout(readinessTimeout);
      readinessTimeout=null;
      document.querySelectorAll('[data-action="careers-test-integrations"]').forEach(button=>{
        button.disabled=false;button.textContent="Check readiness";
      });
    }
    function renderRecruitingIntegrations(recruiting) {
      if(!canCheckRecruiting())return '<p>Ask a recruiting manager to review system readiness.</p>';
      const {checks,previous,known,summary,when}=readinessReport(recruiting);
      const groups=readinessGroups.map(([name,description,rows])=>{
        const needsReview=rows.some(([key])=>!checkPassed(checks[key]));
        return `<details class="rf-checks" ${known&&needsReview?"open":""}>
          <summary>${escapeHtml(name)} <span>${!known?"Unchecked":needsReview?"Review":"Checked"}</span></summary>
          <p>${escapeHtml(description)}</p>
          ${rows.map(([key,label,remedy])=>{
            const status=checks[key],ok=checkPassed(status);
            const change=known&&previous[key]&&checkPassed(previous[key])!==ok?(ok?" · Resolved":" · New issue"):"";
            const result=Object.hasOwn(checkLabels,status)?checkLabels[status]:"Unchecked";
            return `<div class="rf-check-row ${known&&!ok?"needs-review":""}">
              <strong>${escapeHtml(label)}</strong><span>${escapeHtml(result+change)}</span>
              ${known&&!ok?`<p>${escapeHtml(remedy)} <code>${escapeHtml(readinessSource(key))}</code></p>`:""}
            </div>`;
          }).join("")}
        </details>`;
      }).join("");
      return `<section class="rf-box">
        <h3>Recruiting readiness</h3>
        <p>${escapeHtml(summary)} · ${escapeHtml(when)}</p>
        <div class="hr-action-row">
          <button class="primary-button" type="button" data-action="careers-test-integrations" ${readinessTimeout?"disabled":""}>${readinessTimeout?"Checking…":"Check readiness"}</button>
          <button class="secondary-button" type="button" data-action="careers-schedule-maintenance">Schedule maintenance</button>
        </div>
        <p>This checks configuration without sending email or changing employee access. Verify delivery, sign-in and a full hire separately in staging.</p>
        ${groups}
      </section>
      ${renderRecruitingRecords("Integration Snapshots",recruiting.integrationSnapshots,"apps")}`;
    }

    function renderRecruitingMailbox(r) {
      return `<p>Accepted means Wix received the event. Verify delivery in Automations before taking further action.</p>
        ${renderRecordTable(r.mailboxMessages.map(m=>({...m,delivery:m.payload?.delivery||m.payload?.state||""})),
          [["Subject",["subject"]],["Status",["delivery"]],["Updated",["updated_at","created_at"]]],{emptyTitle:"No notices",emptyMessage:"Candidate notices appear here."})}`;
    }

    function renderRecruitingSettings(recruiting) {
      const settings = recruiting.settings || {};
      return `
        <div class="hr-workbench-grid equal">
          <section class="hr-panel" style="box-shadow:none">
            <div class="hr-panel-header"><div><h3>Recruiting Settings</h3><p>Recruiting settings</p></div></div>
            <div class="hr-panel-body">
              <form id="careerSettingsForm">
                <div class="hr-form-grid">
                  <label class="hr-field"><span>Default hub</span><input class="hr-input" name="defaultHub" value="${escapeHtml(String(settings.defaultHub || settings.default_hub || ""))}"></label>
                  <label class="hr-field"><span>Career site path</span><input class="hr-input" name="careerSitePath" value="${escapeHtml(String(settings.careerSitePath || settings.career_site_path || "/careers"))}"></label>
                  <label class="hr-field"><span>Document path</span><input class="hr-input" name="documentPath" value="${escapeHtml(String(settings.documentPath || settings.document_path || "/careers/documents"))}"></label>
                  <label class="hr-field"><span>Mailbox mode</span><input class="hr-input" name="mailboxMode" value="${escapeHtml(String(settings.mailboxMode || settings.mailbox_mode || "google"))}"></label>
                  <label class="hr-field wide"><span>Admin notes</span><textarea class="hr-textarea" name="notes">${escapeHtml(String(settings.notes || ""))}</textarea></label>
                </div>
              </form>
              <div class="hr-action-row" style="justify-content:flex-start;margin-top:12px">
                <button class="primary-button" type="submit" form="careerSettingsForm">Save settings</button>
                ${canCheckRecruiting()?rfAction("readiness","Recruiting readiness"):""}
              </div>
            </div>
          </section>
          ${renderRecruitingPanel("Integration Snapshots", recruiting.integrationSnapshots)}
        </div>
      `;
    }

    function renderRecruitingAudit(recruiting) {
      return `
        <div class="hr-action-row" style="margin-bottom:12px">
          <button class="primary-button" type="button" data-action="careers-export-audit">Export audit package</button>
        </div>
        ${renderRecruitingRecords("Recruiting Audit Trail", recruiting.auditEvents, "lock")}
      `;
    }

    function renderRecruitingRecords(title, records, iconName) {
      return `
        <section class="hr-panel" style="box-shadow:none">
          <div class="hr-panel-header"><div><h3>${escapeHtml(title)}</h3><p>${records.length} records</p></div></div>
          <div class="hr-panel-body flush">${renderRecordTable(records, genericColumns(records), { emptyTitle: `No ${title.toLowerCase()}`, emptyMessage: "No records were returned.", emptyIcon: iconName })}</div>
        </section>
      `;
    }

    function renderRecruitingPanel(title, records, action = "") {
      const columns = records.length ? genericColumns(records) : [];
      return `
        <section class="hr-panel" style="box-shadow:none">
          <div class="hr-panel-header"><div><h3>${escapeHtml(title)}</h3><p>${records.length} records</p></div></div>
          <div class="hr-panel-body flush">
            ${renderRecordTable(records, columns, {
              action,
              id: record => String(record.id || record._id || record.candidateId || record.applicantId || record.email || recordName(record)),
              emptyTitle: `No ${title.toLowerCase()}`,
              emptyMessage: "No records were returned.",
              emptyIcon: "document"
            })}
          </div>
        </section>
      `;
    }

    function openCandidateDialog(id) {
      const recruiting = portalState.hr.recruiting;
      const candidate = recruiting.candidates.find(item => recruitingCandidateId(item) === String(id));
      if (!candidate) return;
      hrSelectedCandidateId = String(id);
      const fields = Object.entries(candidate)
        .filter(([key, value]) => !/password|secret|token|credential|wix.?member|^member_?id$|^contact_?id$|^_?id$/i.test(key) && (value === null || typeof value !== "object"))
        .slice(0, 18);

      openDialog({
        id: "candidate-detail",
        title: recordName(candidate),
        subtitle: displayPortalValue(firstRecordValue(candidate, ["stage", "status", "positionApplied", "jobTitle"])),
        body: `
          <div class="detail-grid">
            ${fields.map(([key, value]) => `
              <div class="detail-field">
                <span>${escapeHtml(key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/\b\w/g, char => char.toUpperCase()))}</span>
                <strong>${escapeHtml(displayPortalValue(value))}</strong>
              </div>
            `).join("")}
          </div>
        `,
        footer: `
          <button class="ghost-button" type="button" data-action="close-dialog">Close</button>
          <button class="secondary-button" type="button" data-action="careers-open-profile" data-id="${escapeHtml(String(id))}">Full profile</button>
          ${rfNext(candidate)}
        `
      });
    }

    function offerCandidateDefaults(candidate) {
      const positionId = String(candidate.position_id || candidate.positionId || "");
      const position = (portalState.hr.recruiting.jobPostings || []).find(item =>
        [item.id, item.position_id, item.positionId].some(value => value && String(value) === positionId)
      ) || {};
      const first = String(candidate.first_name || candidate.firstName || "");
      const last = String(candidate.last_name || candidate.lastName || "");
      return {
        candidate_first_name: first,
        candidate_full_name: [first, last].filter(Boolean).join(" "),
        job_title: String(position.title || candidate.jobTitle || candidate.payload?.positionApplied || ""),
        department: String(position.department || ""),
        work_location: String(position.location || candidate.payload?.location || ""),
        employment_type: String(position.employment_type || "")
      };
    }

    function openRecruitingOfferComposer(id, returnToHire = false) {
      if (!hasRecruitingAccess() || !canManageHrRecords()) return;
      const candidate = portalState.hr.recruiting.candidates.find(item => recruitingCandidateId(item) === String(id));
      const template = $("sfOfferComposerTemplate");
      if (!candidate || !template?.content || !Element.prototype.attachShadow) {
        showToast("Offer editor unavailable", "The offer letter editor could not be opened.", "warning");
        return;
      }
      openDialog({
        id: "recruiting-offer", title: "Prepare New York offer letter", subtitle: recordName(candidate),
        body: `<p class="hr-note">Drafts remain in this session. Download a copy before closing or refreshing. Review the terms for the employment location.</p><div id="sfOfferComposerMount"></div>`,
        footer: `<button class="ghost-button" type="button" data-action="close-dialog">Cancel</button><button class="secondary-button" type="button" data-action="careers-use-offer">Use offer details</button><button class="primary-button" type="button" data-action="careers-issue-offer">Submit for pay review</button>`
      });
      $("modalRoot")?.querySelector(".dialog")?.classList.add("sf-offer-dialog");
      const mount = $("sfOfferComposerMount");
      const root = mount.attachShadow({ mode: "open" });
      root.appendChild(template.content.cloneNode(true));
      const byId = name => root.getElementById(`sfo-${name}`);
      const form = byId("offer-form"), status = byId("form-status"), letter = byId("letter");
      const controls = Array.from(form.querySelectorAll("input, select, textarea"));
      const inputs = Object.fromEntries(controls.map(control => [control.name, control]));
      const dateFields = new Set(["offer_date", "start_date", "acceptance_deadline"]);
      const getData = () => Object.fromEntries(controls.map(control => [control.name, String(control.value || "").trim()]));
      const formatDate = value => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
        const parsed = new Date(value + "T12:00:00Z");
        return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat("en-US", { year:"numeric", month:"long", day:"numeric", timeZone:"UTC" }).format(parsed);
      };
      function renderOffer() {
        const data = getData();
        letter.querySelectorAll("[data-slot]").forEach(node => {
          const value = data[node.dataset.slot] || "";
          node.textContent = value ? (dateFields.has(node.dataset.slot) ? formatDate(value) : value) : node.dataset.placeholder;
          node.classList.toggle("placeholder", !value);
        });
        byId("brand-clause").textContent = data.operating_brand ? `, operating as ${data.operating_brand}` : "";
        byId("phone-clause").textContent = data.contact_phone ? ` or ${data.contact_phone}` : "";
        controls.forEach(control => { if (control.checkValidity()) control.removeAttribute("aria-invalid"); });
      }
      function validateOffer() {
        const invalid = controls.filter(control => !control.checkValidity() || (control.required && !String(control.value || "").trim()));
        controls.forEach(control => invalid.includes(control) ? control.setAttribute("aria-invalid", "true") : control.removeAttribute("aria-invalid"));
        status.textContent = invalid.length ? `Complete or correct ${invalid.length} required ${invalid.length === 1 ? "field" : "fields"} before continuing.` : "";
        if (invalid.length) invalid[0].focus();
        return invalid.length === 0;
      }
      function completedOfferHtml() {
        renderOffer();
        const output = document.implementation.createHTMLDocument("SKANDI | Offer of Employment");
        output.documentElement.lang = "en";
        const charset = output.createElement("meta"); charset.setAttribute("charset", "utf-8"); output.head.insertBefore(charset, output.head.firstChild);
        const viewport = output.createElement("meta"); viewport.name = "viewport"; viewport.content = "width=device-width, initial-scale=1"; output.head.appendChild(viewport);
        output.head.appendChild(byId("offer-styles").cloneNode(true));
        output.body.className = "exported"; output.body.appendChild(letter.cloneNode(true));
        return "<!doctype html>\n" + output.documentElement.outerHTML;
      }
      function offerBlob() { return new Blob([completedOfferHtml()], { type:"text/html;charset=utf-8" }); }
      byId("download-button").addEventListener("click", () => {
        if (!validateOffer()) return;
        const url = URL.createObjectURL(offerBlob()), link = document.createElement("a");
        link.href = url; link.download = "SKANDI_Employment_Offer_Letter.html"; document.body.appendChild(link); link.click(); link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      byId("print-button").addEventListener("click", () => {
        if (!validateOffer()) return;
        const printStyle = document.createElement("style");
        printStyle.textContent = '@page{size:letter;margin:.38in .42in .48in}@media print{body.sf-offer-printing #skandi-shell-root> :not(#skandi-app-root),body.sf-offer-printing #skandi-app-root> :not(#modalRoot),body.sf-offer-printing #modalRoot .dialog-header,body.sf-offer-printing #modalRoot .dialog-footer,body.sf-offer-printing #modalRoot .hr-note{display:none!important}body.sf-offer-printing #modalRoot .modal-backdrop,body.sf-offer-printing #modalRoot .dialog,body.sf-offer-printing #modalRoot .dialog-body{position:static!important;display:block!important;max-height:none!important;width:auto!important;overflow:visible!important;box-shadow:none!important;background:white!important;border:0!important;padding:0!important;margin:0!important}}';
        document.head.appendChild(printStyle); document.body.classList.add("sf-offer-printing");
        const clean = () => { document.body.classList.remove("sf-offer-printing"); printStyle.remove(); };
        window.addEventListener("afterprint", clean, { once:true }); window.setTimeout(clean, 300000);
        window.print();
      });
      form.addEventListener("input", renderOffer); form.addEventListener("change", renderOffer); form.addEventListener("submit", event => event.preventDefault());
      const now = new Date();
      inputs.offer_date.value = [now.getFullYear(), String(now.getMonth()+1).padStart(2,"0"), String(now.getDate()).padStart(2,"0")].join("-");
      const savedOffer = candidate.payload?.recruitingOffer?.offerDetails || candidate.payload?.staffOnboarding?.offerDetails;
      for (const [name, value] of Object.entries(recruitingOfferDrafts.get(String(id)) || savedOffer || offerCandidateDefaults(candidate))) {
        if (inputs[name]) inputs[name].value = value == null ? "" : String(value);
      }
      renderOffer();
      activeOfferComposer = { candidateId:String(id), returnToHire, getData, validate:validateOffer,getOfferText:()=>{renderOffer();return letter.innerText;} };
    }

    function openHireCandidateDialog(id) {
      const candidate = portalState.hr.recruiting.candidates.find(item => recruitingCandidateId(item) === String(id));
      if (!candidate) return;
      const prepared = recruitingOfferDrafts.has(String(id));
      const requiresSignature=candidate.candidate_profile_id||candidate.payload?.recruitingOffer;
      openDialog({
        id:"candidate-hire", title:"Hire candidate", subtitle:recordName(candidate),
        body:`<form id="careerHireForm"><input type="hidden" name="candidateId" value="${escapeHtml(String(id))}"><p>The corporate email address will be generated automatically. The candidate’s existing email will be used for their staff sign-in while the corporate mailbox is being set up.</p>${requiresSignature?'<p>Hiring uses the accepted offer on file. The server verifies its signed receipt.</p>':`${rfField("exceptionReference","HR approval reference for manual hire","","text","required")}<p>Optional attachment for a manual hire</p><button class="secondary-button" type="button" data-action="careers-prepare-hire-offer" data-id="${escapeHtml(String(id))}">${prepared?"Edit offer letter":"Prepare offer letter"}</button>`}</form>`,
        footer:`<button class="ghost-button" type="button" data-action="close-dialog">Cancel</button><button class="primary-button" type="submit" form="careerHireForm">Hire and create staff account</button>`
      });
    }

    function openNewCandidateDialog() {
      openDialog({
        id: "candidate-new",
        title: "Add candidate",
        subtitle: "Create a recruiting record in SuccessFactors.",
        body: `
          <form id="candidateForm">
            <div class="hr-form-grid">
              ${[
                ["firstName", "First name"],
                ["lastName", "Last name"],
                ["email", "Email"],
                ["phone", "Phone"],

                ["location", "Location / base"]
              ].map(([name, label]) => `<label class="hr-field"><span>${label}</span><input class="hr-input" name="${name}" ${["firstName", "lastName", "email"].includes(name) ? "required" : ""}></label>`).join("")}
              <label class="hr-field">
                <span>Vacancy</span><select class="hr-select" name="positionId"><option value="">Manual hire · HR approval required</option>${portalState.hr.recruiting.jobPostings.filter(j=>j.status==="PUBLISHED").map(j=>orgOption(j.title,j.position_id,"")).join("")}</select></label><label class="hr-field">
                <span>Stage</span>
                <select class="hr-select" name="stage">${RECRUITING_STAGES.filter(([k])=>!["offer","hired"].includes(k)).map(([id, label]) => `<option value="${id}">${label}</option>`).join("")}</select>
              </label>
            </div>
          </form>
        `,
        footer: `
          <button class="ghost-button" type="button" data-action="close-dialog">Cancel</button>
          <button class="primary-button" type="submit" form="candidateForm">${icon("check", 15)} Save candidate</button>
        `
      });
    }

    function openNewHistoryDialog() {
      const candidate = selectedRecruitingCandidate();
      if (!candidate) return;
      openDialog({
        id: "history-new",
        title: "Add 5-year history segment",
        subtitle: recordName(candidate),
        body: `
          <form id="careerHistoryForm">
            <input type="hidden" name="candidateId" value="${escapeHtml(recruitingCandidateId(candidate))}">
            <div class="hr-form-grid">
              <label class="hr-field"><span>Employer / Activity</span><input class="hr-input" name="employer" required></label>
              <label class="hr-field"><span>Role / Reason</span><input class="hr-input" name="role"></label>
              <label class="hr-field"><span>Start date</span><input class="hr-input" type="date" name="startDate" required></label>
              <label class="hr-field"><span>End date</span><input class="hr-input" type="date" name="endDate"></label>
              <label class="hr-field wide"><span>Description</span><textarea class="hr-textarea" name="description"></textarea></label>
            </div>
          </form>
        `,
        footer: `<button class="ghost-button" type="button" data-action="close-dialog">Cancel</button><button class="primary-button" type="submit" form="careerHistoryForm">Save segment</button>`
      });
    }

    function openRecruitingRecordDialog(kind) {
      const candidate = selectedRecruitingCandidate();
      if (!candidate) return;
      const candidateId = recruitingCandidateId(candidate);
      const config = {

        training: {
          id: "careerTrainingForm", title: "Add DGR / training record",
          fields: [
            ["course", "Course / Qualification", "text"], ["status", "Status", "text"],
            ["completedAt", "Completed at", "date"], ["validUntil", "Valid until", "date"]
          ]
        },
        onboarding: {
          id: "careerOnboardingForm", title: "Add onboarding task",
          fields: [
            ["taskName", "Task", "text"], ["dueAt", "Due at", "datetime-local"],
            ["status", "Status", "text"], ["notes", "Notes", "textarea"]
          ]
        }
      }[kind];
      if (!config) return;
      openDialog({
        id: `${kind}-new`,
        title: config.title,
        subtitle: recordName(candidate),
        body: `
          <form id="${config.id}">
            <input type="hidden" name="candidateId" value="${escapeHtml(candidateId)}">
            <div class="hr-form-grid">
              ${config.fields.map(([name, label, type]) => type === "textarea"
                ? `<label class="hr-field wide"><span>${label}</span><textarea class="hr-textarea" name="${name}"></textarea></label>`
                : `<label class="hr-field"><span>${label}</span><input class="hr-input" type="${type}" name="${name}"></label>`
              ).join("")}
              ${kind === "onboarding" ? `<label class="hr-field"><span>Assigned to</span><select class="hr-select" name="assignee"><option value="RECRUITING">Recruiting team</option><option value="EMPLOYEE">Linked hired employee</option></select><small>The employee sees their task after staff access is granted. Recruiting must complete required pre-access tasks.</small></label>` : ""}
            </div>
          </form>
        `,
        footer: `<button class="ghost-button" type="button" data-action="close-dialog">Cancel</button><button class="primary-button" type="submit" form="${config.id}">Save</button>`
      });
    }

    function renderHrPerformance() {
      const reports = EC.reports(portalState.hr.reports);
      const tabs = [
        ["reports", "Overview"],
        ["goals", "Goals"],
        ["qualifications", "Qualifications"],
        ["training", "Training"],
        ["compliance", "Compliance"]
      ];
      const collections = {
        goals: reports.goals,
        qualifications: reports.qualifications,
        training: reports.training,
        compliance: reports.compliance
      };
      let content;
      if (currentPerformanceView === "reports") {
        content = `
          ${renderHrKpis([
            ["Goals", reports.goals.length, "Performance goals"],
            ["Qualifications", reports.qualifications.length, "Recorded qualifications"],
            ["Expiring", reports.expiries.length, "Credential alerts"],
            ["Training", reports.training.length, "Learning records"]
          ])}
          <div class="hr-workbench-grid equal">
            ${renderRecruitingPanel("Expiring Credentials", reports.expiries)}
            ${renderRecruitingPanel("Compliance Reports", reports.compliance)}
          </div>
        `;
      } else {
        const records = collections[currentPerformanceView] || [];
        content = renderRecordTable(records, genericColumns(records), {
          emptyTitle: `No ${currentPerformanceView} records`,
          emptyMessage: "No records were returned for this report.",
          emptyIcon: "learning"
        });
      }
      return `
        <section class="hr-panel">
          <div class="hr-panel-header">
            <div><h2>Performance & Learning</h2><p>Goals, qualifications, training and compliance</p></div>
            <button class="secondary-button" type="button" data-action="hr-refresh">${icon("clock", 15)} Refresh reports</button>
          </div>
          <div class="hr-panel-body">
            <div class="hr-subtabs">
              ${tabs.map(([id, label]) => `<button class="hr-subtab ${currentPerformanceView === id ? "active" : ""}" type="button" data-action="performance-tab" data-view="${id}">${label}</button>`).join("")}
            </div>
            ${content}
          </div>
        </section>
      `;
    }

    function badgeRecord() {
      const selected = employeeById(badgeSelectedId) || selectedHrEmployee() || portalState.hr.staff[0] || getProfile();
      return { ...selected, ...badgeOverride };
    }

    function renderHrBadge() {
      const record = badgeRecord();
      const employees = portalState.hr.staff;
      return `
        <div id="view-badge">
          <div class="staff-id-layout staff-id-workspace">
            <section class="hr-panel staff-id-controls">
              <div class="hr-panel-header">
                <div><h2>Staff Badge Control</h2><p>Use an employee record or enter a controlled override</p></div>
              </div>
              <div class="hr-panel-body">
                <label class="hr-field">
                  <span>Employee source</span>
                  <select class="hr-select" id="badgeEmployeeSelect">
                    <option value="">Choose employee</option>
                    ${employees.map(employee => {
                      const id = hrRecordId(employee);
                      return `<option value="${escapeHtml(id)}" ${id && id === badgeSelectedId ? "selected" : ""}>${escapeHtml(recordName(employee))} · ${escapeHtml(displayPortalValue(firstRecordValue(employee, ["skId", "employeeId"])))}</option>`;
                    }).join("")}
                  </select>
                </label>
                <div class="staff-id-button-row record-top-actions">
                  <button class="secondary-button" type="button" data-action="badge-flip">${icon("profile", 15)} Flip card</button>
                  <button class="secondary-button" type="button" data-action="badge-manual-toggle">${icon("settings", 15)} Manual override</button>
                  <button class="primary-button" type="button" data-action="badge-print">${icon("download", 15)} Print badge</button>
                </div>
                <form id="badgeManualForm" class="staff-id-manual-form ${badgeManualOpen ? "visible" : ""}">
                  <div class="hr-note warning" style="margin-bottom:10px">Manual values are temporary until the parent service confirms a badge action.</div>
                  <div class="staff-id-form-grid">
                    ${[
                      ["fullName", "Printed name"],
                      ["jobTitle", "Role / title"],
                      ["assignedDepartment", "Department"],
                      ["assignedBase", "Base"],
                      ["skId", "SK-ID"],
                      ["employeeId", "Employee ID"],
                      ["badgeExpiryDate", "Badge expiry"],
                      ["corporateEmailAddress", "Corporate email"],
                      ["emergencyContactPhone", "Emergency phone"],
                      ["photoUrl", "Photo URL"]
                    ].map(([name, label]) => `
                      <label class="hr-field ${name === "photoUrl" ? "staff-id-form-row-full" : ""}">
                        <span>${label}</span>
                        <input class="hr-input" name="${name}" value="${escapeHtml(String(badgeOverride[name] || ""))}">
                      </label>
                    `).join("")}
                  </div>
                  <div class="staff-id-button-row">
                    <button class="primary-button" type="submit">${icon("check", 15)} Apply preview</button>
                    <button class="ghost-button" type="button" data-action="badge-clear-override">Clear override</button>
                  </div>
                </form>
              </div>
            </section>

            <section class="hr-panel staff-id-preview-panel">
              <div class="hr-panel-header" style="width:100%">
                <div><h2 class="staff-id-preview-title">Badge Preview</h2><p class="staff-id-preview-note">Front and back remain available through the flip control.</p></div>
                ${statusBadge(displayPortalValue(firstRecordValue(record, ["badgeStatus", "airportBadgeStatus"], "Preview")))}
              </div>
              <div class="hr-panel-body">
                <div class="staff-id-preview-box">${renderBadgeCard(record)}</div>
              </div>
            </section>
          </div>
        </div>
      `;
    }

    function renderBadgeCard(record = {}) {
      const photo = recordPhoto(record);
      const name = recordName(record);
      const title = displayPortalValue(firstRecordValue(record, ["jobTitle", "positionTitle", "position", "role"], "STAFF"));
      const department = displayPortalValue(firstRecordValue(record, ["assignedDepartment", "department"], "SKANDI TRAVELS"));
      const base = displayPortalValue(firstRecordValue(record, ["assignedBase", "station", "base", "baseAirportIata"]));
      const skId = displayPortalValue(firstRecordValue(record, ["skId", "skID", "employeeId"], "PENDING"));
      const employeeId = displayPortalValue(firstRecordValue(record, ["employeeId", "employeeNumber"], skId));
      const issued = displayPortalValue(firstRecordValue(record, ["badgeIssueDate", "airportBadgeIssueDate", "hireDate"]));
      const expires = displayPortalValue(firstRecordValue(record, ["badgeExpiryDate", "airportBadgeExpiryDate", "airportSecurityBadgeExpiry"]));
      const email = displayPortalValue(firstRecordValue(record, ["corporateEmailAddress", "workEmail", "companyEmail"]));
      const phone = displayPortalValue(firstRecordValue(record, ["emergencyContactPhone", "workPhone", "phone"]));
      const manager = displayPortalValue(firstRecordValue(record, ["managerName", "reportsToName"]));
      const barcode = `${skId}|${employeeId}|${base}`.replace(/[^\w|.-]/g, "").slice(0, 48);
      return `
        <article class="staff-id-card ${badgeShowBack ? "show-back" : ""}" aria-label="SKANDI staff badge for ${escapeHtml(name)}">
          <div class="staff-id-inner">
            <section class="staff-id-face staff-id-front">
              <div class="staff-id-card-head">
                <div class="staff-id-logo-wrap">
                  <span class="staff-id-logo-box">
                    <img class="staff-id-logo-img" data-master-logo="[LEAVE_PLACEHOLDER]" alt="SKANDI">
                  </span>
                </div>
                <div class="staff-id-card-head-text">
                  <div class="staff-id-topline">RIAINTRA</div>
                  <div class="staff-id-head-role">${escapeHtml(title)}</div>
                </div>
              </div>
              <div class="staff-id-body">
                <div class="staff-id-photo-row">
                  <div class="staff-id-photo-frame">
                    ${photo ? `<img class="staff-id-photo" src="${escapeHtml(photo)}" alt="${escapeHtml(name)}" style="display:block">` : `
                      <div class="staff-id-photo-placeholder">
                        <span class="staff-id-photo-circle">${escapeHtml(recordInitials(record))}</span>
                        <span>STAFF PHOTO</span>
                      </div>
                    `}
                  </div>
                </div>
                <div class="staff-id-name-block">
                  <div class="staff-id-name">${escapeHtml(name)}</div>
                  <div class="staff-id-dept">${escapeHtml(department)}</div>
                </div>
                <div class="staff-id-meta-grid">
                  <div><div class="staff-id-meta-label">SK-ID</div><div class="staff-id-meta-value">${escapeHtml(skId)}</div></div>
                  <div><div class="staff-id-meta-label">Base</div><div class="staff-id-meta-value">${escapeHtml(base)}</div></div>
                  <div><div class="staff-id-meta-label">Issued</div><div class="staff-id-meta-value">${escapeHtml(issued)}</div></div>
                  <div><div class="staff-id-meta-label">Expires</div><div class="staff-id-meta-value">${escapeHtml(expires)}</div></div>
                  <div class="staff-id-meta-wide"><div class="staff-id-meta-label">Employee ID</div><div class="staff-id-meta-value">${escapeHtml(employeeId)}</div></div>
                </div>
                <div class="staff-id-card-footer">
                  <div class="staff-id-barcode">
                    <div class="staff-id-barcode-inner"></div>
                    <div class="staff-id-barcode-text">${escapeHtml(barcode)}</div>
                  </div>
                  <div class="staff-id-footer-row">
                    <span class="staff-id-footer-left">Property of SKANDI Travels</span>
                    <span class="staff-id-footer-right">ID <span>${escapeHtml(skId)}</span></span>
                  </div>
                </div>
              </div>
            </section>

            <section class="staff-id-face staff-id-back">
              <div class="staff-id-back-inner">
                <div class="staff-id-mag-strip"></div>
                <div class="staff-id-back-section">
                  <div class="staff-id-back-title">Identification</div>
                  <div class="staff-id-back-body">This badge is issued to <strong>${escapeHtml(name)}</strong>. It remains the property of SKANDI Travels.</div>
                </div>
                <div class="staff-id-back-grid">
                  <div><div class="staff-id-back-label">SK-ID</div><div class="staff-id-back-value">${escapeHtml(skId)}</div></div>
                  <div><div class="staff-id-back-label">Base</div><div class="staff-id-back-value">${escapeHtml(base)}</div></div>
                  <div><div class="staff-id-back-label">Manager</div><div class="staff-id-back-value">${escapeHtml(manager)}</div></div>
                  <div><div class="staff-id-back-label">Expires</div><div class="staff-id-back-value">${escapeHtml(expires)}</div></div>
                  <div style="grid-column:1/-1"><div class="staff-id-back-label">Corporate email</div><div class="staff-id-back-value">${escapeHtml(email)}</div></div>
                  <div style="grid-column:1/-1"><div class="staff-id-back-label">Emergency contact</div><div class="staff-id-back-value">${escapeHtml(phone)}</div></div>
                </div>
                <div class="staff-id-chip-area">
                  <span class="staff-id-chip-left">Report a lost badge immediately to RIAINTRA ServiceDesk.</span>
                  <span class="staff-id-chip-right">Access is role controlled.</span>
                </div>
                <div class="staff-id-mini-barcode">
                  <div class="staff-id-mini-barcode-inner"></div>
                  <div class="staff-id-mini-code">${escapeHtml(barcode)}</div>
                </div>
                <div class="staff-id-back-footer">
                  <span>SKANDI TRAVELS</span>
                  <span>${escapeHtml(employeeId)}</span>
                </div>
              </div>
            </section>
          </div>
        </article>
      `;
    }


    function renderHrAccess() {
      const employees = portalState.hr.staff;
      const record = selectedHrEmployee() || employees[0] || null;
      if (record && !hrSelectedEmployeeId) hrSelectedEmployeeId = hrRecordId(record);
      const tokens = record ? profileAccessTokens(record) : [];
      const portalResults = portalState.hr.access.portalResults;
      return `
        <div class="hr-workbench-grid">
          <section class="hr-panel">
            <div class="hr-panel-header">
              <div><h2>Access & Portal Permissions</h2><p>Permissions from the employee's access role and permission preset</p></div>
            </div>
            <div class="hr-panel-body">
              <label class="hr-field" style="margin-bottom:14px">
                <span>Employee</span>
                <select class="hr-select" id="accessEmployeeSelect">
                  <option value="">Choose employee</option>
                  ${employees.map(employee => {
                    const id = hrRecordId(employee);
                    return `<option value="${escapeHtml(id)}" ${id === hrSelectedEmployeeId ? "selected" : ""}>${escapeHtml(recordName(employee))} · ${escapeHtml(displayPortalValue(firstRecordValue(employee, ["skId", "employeeId"])))}</option>`;
                  }).join("")}
                </select>
              </label>
              ${record ? `
                <div class="hr-note" style="margin-bottom:12px">Access follows the employee's position and permission preset. Change the assignment in <b>Employee Central → Employment Information</b>.</div>
                <div class="hr-permission-grid">
                  ${HR_PERMISSIONS.map(([key, label, description]) => {
                    const enabled = tokens.includes(key.toLowerCase()) || record.permissions?.[key] === true || record.access?.[key] === true;
                    return `
                      <div class="hr-permission">
                        <input type="checkbox" ${enabled ? "checked" : ""} disabled aria-label="${escapeHtml(label)}">
                        <span><strong>${escapeHtml(label)}</strong><small>${escapeHtml(description)}</small></span>
                      </div>
                    `;
                  }).join("")}
                </div>
              ` : renderEmptyState("No employee selected", "Choose an employee to review access.", "lock")}
            </div>
          </section>
          <aside class="hr-panel">
            <div class="hr-panel-header"><div><h2>Portal Diagnostics</h2><p>Current access checks</p></div></div>
            <div class="hr-panel-body flush">
              ${portalResults.length
                ? renderRecordTable(portalResults, genericColumns(portalResults), { emptyIcon: "lock" })
                : renderEmptyState("No diagnostics returned", "Portal access results will appear after an HR refresh.", "lock")}
            </div>
          </aside>
        </div>
      `;
    }

    /* =========================================================
       Dialogs, search, portal rendering and interaction
       ========================================================= */
    function openDialog({ id = "dialog", title = "", subtitle = "", body = "", footer = "" } = {}) {
      activeDialogId = id;
      document.body.classList.add("modal-open");
      const root = $("modalRoot");
      if (!root) return;
      root.innerHTML = `
        <div class="modal-backdrop" data-action="close-dialog" role="presentation">
          <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="${escapeHtml(id)}-title" data-dialog-panel>
            <header class="dialog-header">
              <div>
                <h2 id="${escapeHtml(id)}-title">${escapeHtml(title)}</h2>
                ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ""}
              </div>
              <button class="icon-button" type="button" data-action="close-dialog" aria-label="Close dialog">${icon("close", 19)}</button>
            </header>
            <div class="dialog-body">${body}</div>
            ${footer ? `<footer class="dialog-footer">${footer}</footer>` : ""}
          </section>
        </div>
      `;
      requestAnimationFrame(() => {
        const focusTarget = root.querySelector("input, select, textarea, button");
        if (focusTarget) focusTarget.focus({ preventScroll: true });
      });
    }

    function closeDialog() {
      activeDialogId = null;
      activeOfferComposer = null;
      document.body.classList.remove("modal-open");
      const root = $("modalRoot");
      if (root) root.innerHTML = "";
    }

    function showActionError(action, message) {
      const origin = actionOrigins.get(action) || lastActionOrigin;
      let anchor = origin?.node?.isConnected ? origin.node : null;
      if (!anchor && origin?.formId) anchor = [...document.querySelectorAll("[form]")].find(node=>node.getAttribute("form")===origin.formId) || document.getElementById(origin.formId)?.querySelector('button[type="submit"]');
      if (!anchor && origin?.action) anchor = [...document.querySelectorAll("[data-action]")].find(node => node.dataset.action === origin.action && (!origin.id || node.dataset.id === origin.id));
      if (!anchor) anchor = document.querySelector("#mainContent .page-actions button, #mainContent button, #portal button");
      if (!anchor?.parentElement) return;
      anchor.parentElement.querySelector(":scope > .sf-inline-error")?.remove();
      const error = document.createElement("span"); error.className="sf-inline-error"; error.setAttribute("role","alert");
      error.textContent = String(message || "This action could not be completed. Try again.").replace(/Wix Member|Wix account|Wix/gi, "staff account").replace(/backend/gi, "system");
      anchor.insertAdjacentElement("afterend", error);
    }

    function showToast(title, message, type = "info") {
      if (type === "warning" && title !== "Archive requested") showActionError("", message);
    }

    function renderDevTools() {
      if (!EMBED_CONFIG.devTools) return "";
      return `
        <aside class="dev-tools ${devToolsCollapsed ? "collapsed" : ""}">
          <div class="dev-tools-head">
            <strong>Embed diagnostics</strong>
            <button class="dev-toggle" type="button" data-action="toggle-dev-tools">${devToolsCollapsed ? "+" : "−"}</button>
          </div>
          <div class="dev-tools-body">
            <span class="dev-label">Status: ${escapeHtml(portalState.status)}</span>
            <span class="dev-label">Role: ${escapeHtml(currentUserRole || "none")}</span>
            <span class="dev-label">Parent origin: ${escapeHtml(parentOrigin)}</span>
            <button class="ghost-button" type="button" data-action="request-bootstrap">Request bootstrap</button>
          </div>
        </aside>
      `;
    }

    function renderPortal({ background = false } = {}) {
      const portal = $("portal");
      if (!portal) return;
      const editing = portal.querySelector('form[data-sf-dirty="true"]') || (portal.contains(document.activeElement) && document.activeElement?.matches("input, select, textarea"));
      if (background && editing) return;
      let page;
      if (!portalState.connected) {
        page = renderConnectionState();
      } else {
        const renderers = {
          home: renderHome,
          tasks: renderTasksPage,
          apps: renderAppsPage,
          news: renderNewsPage,
          profile: renderProfilePage,
          directory: renderDirectoryPage,
          app: renderAppWorkspacePage,
          hr: renderHrAdminPage
        };
        page = Object.hasOwn(renderers,currentView)?renderers[currentView]():EC.render(currentView);
      }
      const markup = renderShell() + page + renderDevTools();
      if (markup === lastPortalMarkup && portal.childNodes.length) return;
      lastPortalMarkup = markup;
      portal.innerHTML = markup;
      applyHrReadOnlyControls();
      if (window.matchMedia?.("(max-width: 680px)")?.matches) {
        const rail = portal.querySelector(".top-nav-inner");
        const active = rail?.querySelector('.nav-button[aria-current="page"]');
        if (rail && active) {
          const difference = active.getBoundingClientRect().left - rail.getBoundingClientRect().left - (rail.clientWidth - active.offsetWidth) / 2;
          rail.scrollLeft += difference;
        }
      }

    }

    function globalSearchItems(query) {
      const normalized = String(query || "").trim().toLowerCase();
      if (!normalized) return [];
      const results = EC.search(normalized);
      roleItems("applicationTiles").forEach(item => {
        if (`${item.title} ${item.subtitle} ${item.group}`.toLowerCase().includes(normalized)) {
          results.push({ type: "app", id: item.id, title: item.title, subtitle: item.subtitle, icon: item.icon });
        }
      });
      roleItems("toDoTasks").forEach(item => {
        if (`${item.title} ${item.description} ${item.category}`.toLowerCase().includes(normalized)) {
          results.push({ type: "task", id: item.id, title: item.title, subtitle: item.description, icon: item.icon });
        }
      });
      roleItems("newsItems").forEach(item => {
        if (`${item.title} ${item.summary} ${item.category}`.toLowerCase().includes(normalized)) {
          results.push({ type: "news", id: item.id, title: item.title, subtitle: item.summary, icon: item.icon });
        }
      });
      portalState.colleagues.forEach(item => {
        if (recordSearchText(item).includes(normalized)&&!results.some(r=>r.id==="person:"+item.skId)) {
          results.push({ type: "colleague", id: item.skId || item.corporateEmailAddress || item.displayName, title: recordName(item), subtitle: item.jobTitle || item.department, icon: "profile" });
        }
      });
      return results.slice(0, 12);
    }

    function updateGlobalSearch(query) {
      const input = $("globalSearch");
      const host = $("searchResults");
      if (!input || !host) return;
      const results = globalSearchItems(query);
      input.setAttribute("aria-expanded", String(Boolean(query)));
      if (!query) {
        host.innerHTML = "";
        host.className = "";
        return;
      }
      host.className = "search-results";
      host.innerHTML = `
        <div class="search-results-head"><strong>Search results</strong><span>${results.length}</span></div>
        ${results.length ? results.map(result => `
          <button class="search-result" type="button" data-action="search-open" data-type="${escapeHtml(result.type)}" data-id="${escapeHtml(String(result.id))}">
            <span class="search-result-icon">${icon(result.icon || "search", 17)}</span>
            <span><strong>${escapeHtml(result.title)}</strong><span>${escapeHtml(displayPortalValue(result.subtitle))}</span></span>
            <span class="search-result-type">${escapeHtml(result.type)}</span>
          </button>
        `).join("") : '<div class="search-empty">No matching people, apps, tasks, or news.</div>'}
      `;
    }

    function openNewsDialog(id) {
      const item = roleItems("newsItems").find(news => news.id === String(id));
      if (!item) return;
      openDialog({
        id: "news-detail",
        title: item.title,
        subtitle: [item.category, item.date].filter(Boolean).join(" · "),
        body: `<div class="dialog-summary">${escapeHtml(item.details || item.summary).replace(/\n/g, "<br>")}</div>`,
        footer: '<button class="primary-button" type="button" data-action="close-dialog">Close</button>'
      });
    }

    function openTaskDialog(id) {
      const task = roleItems("toDoTasks").find(item => item.id === String(id));
      if (!task) return;
      if(task.requiresReview)return EC.handle("gate:"+task.id);
      const done = completedTasks.has(task.id);
      openDialog({
        id: "task-detail",
        title: task.title,
        subtitle: [task.category, task.due].filter(Boolean).join(" · "),
        body: `
          <div class="dialog-summary">${escapeHtml(task.description)}</div>
          <div class="detail-grid">
            <div class="detail-field"><span>Priority</span><strong>${escapeHtml(task.priority)}</strong></div>
            <div class="detail-field"><span>Owner</span><strong>${escapeHtml(displayPortalValue(task.owner))}</strong></div>
            <div class="detail-field"><span>Reference</span><strong>${escapeHtml(displayPortalValue(task.reference))}</strong></div>
            <div class="detail-field"><span>Status</span><strong>${done ? "Completed" : "Open"}</strong></div>
          </div>
        `,
        footer: `
          <button class="ghost-button" type="button" data-action="dismiss-task" data-id="${escapeHtml(task.id)}">Dismiss</button>
          ${done ? "" : `<button class="primary-button" type="button" data-action="complete-task" data-id="${escapeHtml(task.id)}">${icon("check", 15)} Mark complete</button>`}
        `
      });
    }

    function openHelpDialog() {
      openDialog({
        id: "portal-help",
        title: "SuccessFactors Portal Help",
        subtitle: "RIAINTRA employee and HR support",
        body: `
          <div class="dialog-summary">If your information does not load, check your staff session and try refreshing your workspace.</div>
          <div class="detail-grid">
            <div class="detail-field"><span>Connection</span><strong>${escapeHtml(portalState.status)}</strong></div>
            <div class="detail-field"><span>Role</span><strong>${escapeHtml(currentUserRole || "Not loaded")}</strong></div>
            <div class="detail-field"><span>Employee</span><strong>${escapeHtml(getRole().userName)}</strong></div>
            <div class="detail-field"><span>SK-ID</span><strong>${escapeHtml(getRole().employeeId)}</strong></div>
          </div>
        `,
        footer: `
          <button class="ghost-button" type="button" data-action="navigate-parent" data-path="/riaintra/home/helpdesk">Open ServiceDesk</button>
          <button class="primary-button" type="button" data-action="close-dialog">Close</button>
        `
      });
    }

    function openRbacDialog() {
      const profile = getProfile();
      const ctx = canonicalOrgContext(profile);
      const tokens = profileAccessTokens(profile);
      const accessPurpose = ctx.accessMeta?.purpose || "No explicit ALTEA access-role code returned";
      openDialog({
        id: "rbac-detail",
        title: "My Access & Organization Scope",
        subtitle: "Your SKANDI profile and organization",
        body: `
          <div class="detail-grid">
            <div class="detail-field"><span>Job role</span><strong>${escapeHtml([ctx.roleId,ctx.jobTitle].filter(Boolean).join(" · ")||"Not available")}</strong></div>
            <div class="detail-field"><span>Department</span><strong>${escapeHtml([ctx.departmentId,ctx.departmentName].filter(Boolean).join(" · ")||"Not returned")}</strong></div>
            <div class="detail-field"><span>Base / market</span><strong>${escapeHtml([ctx.baseCode,ctx.baseName].filter(Boolean).join(" · ")||"Not returned")}</strong></div>
            <div class="detail-field"><span>ALTEA access role</span><strong>${escapeHtml(ctx.accessRole||"Not explicitly returned")}</strong></div>
            <div class="detail-field"><span>Access purpose</span><strong>${escapeHtml(accessPurpose)}</strong></div>
            <div class="detail-field"><span>Suggested catalog mapping</span><strong>${escapeHtml(ctx.suggestedAccessRole||"—")} · ${escapeHtml(ctx.suggestedPermissionPreset||"—")}</strong></div>
          </div>
          <div class="scope-access-note">Access is based on the employee's approved assignments.</div>
          ${tokens.length ? `<div class="filter-chips" style="margin-top:12px">${tokens.map(token=>`<span class="role-pill">${icon("lock",12)} ${escapeHtml(token)}</span>`).join("")}</div>` : '<div class="dialog-summary" style="margin-top:12px">No explicit permission tokens were returned.</div>'}
        `,
        footer: '<button class="primary-button" type="button" data-action="close-dialog">Close</button>'
      });
    }

    function completeTask(id) {
      const taskId = String(id || "");
      if (!taskId) return;
      requestPortalMutation("INTRANET_TASK_COMPLETE", { id: taskId });
      closeDialog();
      renderPortal();
      showToast("Saving task", "Waiting for backend confirmation.");
    }

    function dismissTask(id) {
      const taskId = String(id || "");
      if (!taskId) return;
      requestPortalMutation("INTRANET_TASK_DISMISS", { id: taskId });
      closeDialog();
      renderPortal();
      showToast("Saving dismissal", "Waiting for backend confirmation.", "info");
    }

    function openApp(id) {
      const app = roleItems("applicationTiles").find(item => item.id === String(id));
      if (!app) return;
      if (app.path && isSafeNavigationPath(app.path)) {
        requestMasterNavigation(app.path);
        return;
      }
      setRoute("app", app.id);
    }

    function downloadCsv(filename, rows) {
      const csv = rows.map(row => row.map(value => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    }

    function serializeForm(form) {
      const payload = {};
      const data = new FormData(form);
      for (const [key, value] of data.entries()) {
        if (Object.prototype.hasOwnProperty.call(payload, key)) {
          payload[key] = Array.isArray(payload[key]) ? [...payload[key], value] : [payload[key], value];
        } else {
          payload[key] = value;
        }
      }
      return payload;
    }

    function captureEmployeeDraft() {
      const form=$("hrEmployeeForm");
      if (!form || form.dataset.sfDirty !== "true") return;
      const key=hrEmployeeDraftMode?"__new__":String(form.elements.namedItem("recordId")?.value || hrSelectedEmployeeId);
      if(!key)return;
      const draft={...(hrEmployeeDrafts.get(key)||{})};
      for(const field of form.querySelectorAll('[data-sf-dirty="true"][name]')) {
        if(!field.disabled && field.type!=="button" && field.type!=="submit") draft[field.name]=field.value;
      }
      if(form.querySelector('#orgProvisionCard [data-sf-dirty="true"]')) {
        for(const field of form.querySelectorAll('#orgProvisionCard [name]')) if(!field.disabled) draft[field.name]=field.value;
      }
      hrEmployeeDrafts.set(key,draft);
    }

    function scheduleWorkspaceTimeout() {
      if (workspaceConnectionTimer) window.clearTimeout(workspaceConnectionTimer);
      workspaceConnectionTimer = window.setTimeout(() => {
        workspaceConnectionTimer = null;
        if (portalState.connected || portalState.status !== "waiting") return;
        portalState.status = "timeout";
        renderPortal();
      }, 18000);
    }

    function requestPortalBootstrap() {
      portalState.status = "waiting";
      portalState.error = null;
      scheduleWorkspaceTimeout();
      post("INTRANET_READY", {
        requestedAt: new Date().toISOString(),
        capabilities: ["employee-profile", "directory", "hr-admin", "recruiting", "badge-control", "company-news", "department-news", "base-news", "canonical-role-scope", "department-scope", "base-market-scope", "destination-scope", "permission-scope"]
      });
      post("HR_READY", { requestedAt: new Date().toISOString() });
      renderPortal();
    }

    function scheduleHrReady() {
      if(hrReadyScheduled) return;
      hrReadyScheduled=true;
      window.setTimeout(()=>post("HR_READY", { requestedAt:new Date().toISOString() }),1200);
    }

    function refreshHrData() {
      if (canAccessHrModule("workforce") || canAccessHrModule("employee") || canAccessHrModule("organization") || canAccessHrModule("performance") || canAccessHrModule("access") || canAccessHrModule("badge")) {
        post("HR_REFRESH", { selectedId: hrSelectedEmployeeId || "" });
      }
      if (hasRecruitingAccess()) {
        post("CAREERS_REFRESH", { embeddedIn: "SKANDI_SUCCESSFACTORS" });
      }
      showToast("Refresh requested", "Only the SuccessFactors modules authorized for your role were refreshed.");
    }

    function openArchiveConfirmation() {
      const record = selectedHrEmployee();
      if (!record) return;
      openDialog({
        id: "archive-employee",
        title: "Archive employee record",
        subtitle: recordName(record),
        body: '<div class="dialog-summary">The employee will be archived after you confirm.</div>',
        footer: `
          <button class="ghost-button" type="button" data-action="close-dialog">Cancel</button>
          <button class="semantic-button danger" type="button" data-action="hr-confirm-archive" data-id="${escapeHtml(hrRecordId(record))}">${icon("warning", 15)} Archive employee</button>
        `
      });
    }

    function rfHandle(action,id,element,event){
      if(!hasRecruitingAccess())return;
      const r=portalState.hr.recruiting,c=r.candidates.find(x=>x.id===id),form=$("careerJobForm");
      const go=(view)=>{if(c)hrSelectedCandidateId=id;currentRecruitingView=view;closeDialog();renderPortal();};
      if(action==="job"){hrSelectedJobId=id;return go("posting");}
      if(action==="plan")return go("onboarding");
      if(action==="profile")return go("candidate");
      if(action==="mail")return go("mailbox");
      if(action==="readiness"&&canCheckRecruiting())return go("integrations");
      if(action==="task")return handleAction("careers-edit-onboarding-task",element,event);
      if(action==="employee"&&c&&canManageHrRecords()){
        const ref=c.payload?.staffOnboarding;
        const record=portalState.hr.staff.find(x=>ref?.agentUserId?hrRecordId(x)===ref.agentUserId:x.skId&&x.skId===ref?.skId);
        if(!record){post("HR_REFRESH");return showToast("Refresh requested","Reopen the employee once the directory loads.","warning");}
        hrSelectedEmployeeId=hrRecordId(record);hrEmployeeDraftMode=false;currentHrView="employee";currentHrEmployeeTab="employment";renderPortal();
        const q=ref.requisition;
        if(q&&!orgRecordRoleId(record)){
          const role=orgCatalog().roles.find(item=>item.role_id===q.role);
          for(const [key,value] of [["orgCountrySelect",q.country],["orgBaseSelect",q.base],["orgDepartmentSelect",role?.department_id],["orgRoleSelect",q.role],["orgManagerSelect",q.manager]]){
            const select=$(key);if(!select||!value||![...select.options].some(o=>o.value===value))break;
            select.value=value;select.dispatchEvent(new Event("change",{bubbles:true}));
          }
        }
        return;
      }
      if(action==="preview"&&form){
        const read=k=>form.elements.namedItem(k)?.value||"";
        const copy=(code,label)=>read(code+"Title")||!code?`<h3>${escapeHtml(label+" · "+read(code?code+"Title":"title"))}</h3>
          <p>${escapeHtml(["department","location","employmentType","salaryRange","deadline"].map(read).filter(Boolean).join(" · "))}</p>
          <div class="rf-copy">${escapeHtml(read(code?code+"Description":"description"))}</div>`:"";
        return openDialog({id:"vacancy-preview",title:"Applicant preview",subtitle:"Private budget and requirements excluded",
          body:copy("","English")+copy("sv","Svenska")+copy("no","Norsk")+copy("da","Dansk")+copy("fi","Suomi"),
          footer:'<button type="button" class="secondary-button" data-action="close-dialog">Back</button>'});
      }
      if(["approve","return","close"].includes(action)&&form){
        const item={id,revision:form.elements.revision.value,action:action.toUpperCase()};
        if(action==="return"){item.reason=window.prompt("Which terms need updating?");if(!item.reason)return;}
        if(action==="close"&&!window.confirm("Close this listing and stop accepting new applications?"))return;
        return post(action==="approve"?"CAREERS_PUBLISH_JOB_POSTING":"CAREERS_SAVE_JOB_POSTING",{item});
      }
      if(action==="schedule"&&c){hrSelectedCandidateId=id;return openInterview();}
      if(action==="interview")return openInterview(r.interviews.find(i=>i.id===id));
      if(action==="reject"&&c&&window.confirm("Decline this application and notify "+recordName(c)+"?"))
        return post("CAREERS_MOVE_CANDIDATE_STAGE",{candidateId:c.id,targetStage:"rejected"});
      if(action==="agreement"&&canManageHrRecords()){
        const templateId=$("careerApprovedOfferForm")?.elements.templateId?.value;
        if(templateId)return post("CAREERS_ISSUE_OFFER",{action:"AGREEMENT",templateId});
        return showToast("Document Creator","Enter your published agreement record ID.","warning");
      }
      if(action==="returnOffer"&&c&&canManageHrRecords()){
        const reason=window.prompt("Reason for returning these terms");
        if(reason)return post("CAREERS_ISSUE_OFFER",{action:"RETURN",candidateId:id,revision:c.updated_at,reason});
      }
      if(action==="reviewOffer"&&c?.payload?.offerReview&&canManageHrRecords()){
        const offer=c.payload.offerReview;
        return openDialog({id:"review-terms",title:"Approve offer · "+recordName(c),subtitle:"Check the signed-off pay, dates and exact text before issuing",
          body:`<form id="rfApproval"><input type="hidden" name="revision" value="${escapeHtml(c.updated_at)}"><input type="hidden" name="candidateId" value="${escapeHtml(id)}">
            <p>${escapeHtml([offer.pay,offer.deadline,offer.startDate].join(" · "))}</p>
            <div class="rf-copy">${escapeHtml(offer.body)}</div><label><input type="checkbox" required> I approve the pay and terms shown for this applicant.</label></form>`,
          footer:'<button type="button" class="secondary-button" data-action="close-dialog">Cancel</button><button type="submit" form="rfApproval" class="primary-button">Approve and issue</button>'});
      }
    }

    function handleAction(action, element, event) {
      if(action.startsWith("rf-"))return rfHandle(action.slice(3),element.dataset.id||"",element,event);
      const id = element.dataset.id || "";
      if(action==="ec")return EC.handle(id);
      if (action === "select-address") {
        event.preventDefault();
        const selected=addressLookupItems[Number(element.dataset.index)], form=addressLookupInput?.form;
        if (!selected || !form) return;
        const values={homeAddressStreet:selected.street,homeAddressCity:selected.city,homeAddressState:selected.state,homeAddressPostalCode:selected.postalCode,homeAddressCountry:selected.country};
        for (const [name,value] of Object.entries(values)) {
          const input=form.elements.namedItem(name);
          if (input && typeof value === "string") {
            if (input.tagName === "SELECT" && value && ![...input.options].some(option=>option.value===value)) {
              const option=document.createElement("option"); option.value=value; option.textContent=value; input.appendChild(option);
            }
            input.value=value; input.dispatchEvent(new Event("change", { bubbles:true }));
          }
        }
        const results=addressLookupInput.closest("label")?.querySelector(".sf-address-results");
        if(results)results.innerHTML="";
        addressLookupItems=[];
      } else if (action === "close-dialog") {
        if (event.target.closest("[data-dialog-panel]") && element.classList.contains("modal-backdrop")) return;
        closeDialog();
      } else if (action === "dismiss-toast") {
        element.closest(".toast")?.remove();
      } else if (action === "toggle-notifications") {
        notificationsOpen = !notificationsOpen;
        profileOpen = false;
        renderPortal();
      } else if (action === "toggle-profile") {
        profileOpen = !profileOpen;
        notificationsOpen = false;
        renderPortal();
      } else if (action === "toggle-mobile-search") {
        mobileSearchOpen = !mobileSearchOpen;
        renderPortal();
        if (mobileSearchOpen) requestAnimationFrame(() => $("globalSearch")?.focus());
      } else if (action === "mark-all-read") {
        roleItems("notifications").forEach(item => readNotifications.add(item.id));
        requestPortalMutation("INTRANET_NOTIFICATIONS_READ", { ids: [...readNotifications] });
        notificationsOpen = false;
        renderPortal();
      } else if (action === "open-help") {
        openHelpDialog();
      } else if (action === "profile-detail") {
        setRoute("profile");
      } else if (action === "profile-settings" || action === "edit-profile") {
        closeShellPopovers();
        openProfileEditor();
      } else if (action === "show-rbac") {
        openRbacDialog();
      } else if (action === "sign-out") {
        post("INTRANET_SIGN_OUT");
      } else if (action === "request-bootstrap") {
        requestPortalBootstrap();
      } else if (action === "refresh-portal") {
        post("INTRANET_REFRESH");
        showToast("Refresh requested", "The parent application is refreshing employee data.");
      } else if (action === "navigate-parent") {
        const path = element.dataset.path || "";
        if (isSafeNavigationPath(path)) {
          closeDialog();
          requestMasterNavigation(path);
        }
      } else if (action === "scroll-tasks") {
        $("todoScroller")?.scrollBy({ left: Number(element.dataset.direction || 1) * 340, behavior: "smooth" });
      } else if (action === "hero-prev" || action === "hero-next") {
        currentNewsIndex += action === "hero-next" ? 1 : -1;
        renderPortal();
      } else if (action === "hero-dot") {
        currentNewsIndex = Number(element.dataset.index || 0);
        renderPortal();
      } else if (action === "open-news") {
        openNewsDialog(id);
      } else if (action === "open-task") {
        openTaskDialog(id);
      } else if (action === "quick-complete-task" || action === "complete-task") {
        completeTask(id);
      } else if (action === "dismiss-task") {
        dismissTask(id);
      } else if (action === "open-app") {
        openApp(id);
      } else if (action === "toggle-favorite") {
        event.stopPropagation();
        favoriteApps.has(id) ? favoriteApps.delete(id) : favoriteApps.add(id);
        requestPortalMutation("INTRANET_FAVORITES_UPDATE", { ids: [...favoriteApps] });
        renderPortal();
      } else if (action === "task-filter") {
        taskFilter = element.dataset.filter || "open";
        renderPortal();
      } else if (action === "app-group-filter") {
        appGroupFilter = element.dataset.filter || "All";
        renderPortal();
      } else if (action === "export-work") {
        const tasks = roleItems("toDoTasks");
        downloadCsv("successfactors-my-work.csv", [
          ["Title", "Category", "Priority", "Due", "Status"],
          ...tasks.map(task => [task.title, task.category, task.priority, task.due, completedTasks.has(task.id) ? "Completed" : "Open"])
        ]);
      } else if (action === "open-colleague") {
        openColleagueDialog(id);
      } else if (action === "refresh-directory") {
        post("INTRANET_COLLEAGUES_REQUEST", { query: directoryQuery });
        showToast("Directory requested", "Waiting for the authenticated directory response.");
      } else if (action === "profile-tab") {
        currentProfileTab = element.dataset.view || "personal";
        renderPortal();
      } else if (action === "search-open") {
        const type = element.dataset.type;
        closeMobileMenu();
        if(type==="action")return EC.handle(id);
        if (type === "app") openApp(id);
        if (type === "task") openTaskDialog(id);
        if (type === "news") openNewsDialog(id);
        if (type === "colleague") openColleagueDialog(id);
      } else if (action === "hr-module") {
        const requested = element.dataset.view || "workforce";
        if (!canAccessHrModule(requested)) {
          showToast("Access restricted", "Your SuccessFactors role does not include this HR module.", "warning");
          return;
        }
        currentHrView = requested;
        currentView = "hr";
        const nextHash = routeHash("hr");
        if (window.location.hash !== nextHash) history.pushState(null, "", nextHash);
        if (requested === "recruiting") post("CAREERS_REFRESH", { embeddedIn: "SKANDI_SUCCESSFACTORS" });
        renderPortal();
      } else if (action === "hr-org-refresh") {
        post("HR_ORG_REFRESH", {});
        showToast("Organization refresh requested", "Reloading departments, bases, job codes and permission presets.");
      } else if (action === "hr-refresh") {
        refreshHrData();
      } else if (action === "hr-workforce-scope") {
        hrWorkforceScope = element.dataset.view || "active";
        renderPortal();
      } else if (action === "hr-select-employee") {
        hrSelectedEmployeeId = id;
        hrEmployeeDraftMode = false;
        renderPortal();
      } else if (action === "hr-open-selected") {
        if (!selectedHrEmployee()) return;
        currentHrView = "employee";
        hrEmployeeDraftMode = false;
        renderPortal();
      } else if (action === "hr-new-employee") {
        hrEmployeeDraftMode = true;
        hrSelectedEmployeeId = "";
        currentHrView = "employee";
        currentHrEmployeeTab = "personal";
        renderPortal();
      } else if (action === "hr-employee-tab") {
        currentHrEmployeeTab = element.dataset.view || "personal";
        renderPortal();
      } else if (action === "hr-generate-skid") {
        const form = $("hrEmployeeForm");
        const item = form ? serializeForm(form) : {};
        post("HR_GENERATE_SKID", { firstName: item.firstName || "", lastName: item.lastName || "", recordId: item.recordId || hrSelectedEmployeeId });
      } else if (action === "hr-archive-employee") {
        openArchiveConfirmation();
      } else if (action === "hr-confirm-archive") {
        post("HR_STAFF_ARCHIVE", { id });
        showToast("Archive requested", "Waiting for backend confirmation.", "warning");
      } else if (action === "hr-use-badge") {
        badgeSelectedId = hrSelectedEmployeeId;
        currentHrView = "badge";
        renderPortal();
      } else if (action === "recruiting-tab") {
        if (!hasRecruitingAccess()) return;
        currentRecruitingView = element.dataset.view || "dashboard";
        currentHrView = "recruiting";
        const nextHash = routeHash("hr");
        if (window.location.hash !== nextHash) history.replaceState(null, "", nextHash);
        renderPortal();
      } else if (action === "careers-refresh") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_REFRESH", { embeddedIn: "SKANDI_SUCCESSFACTORS" });
      } else if (action === "careers-new-candidate") {
        if (!hasRecruitingAccess()) return;
        openNewCandidateDialog();
      } else if (action === "careers-open-candidate") {
        if (!hasRecruitingAccess()) return;
        openCandidateDialog(id);
      } else if (action === "careers-open-profile") {
        if (!hasRecruitingAccess()) return;
        hrSelectedCandidateId = id;
        currentRecruitingView = "candidate";
        closeDialog();
        renderPortal();
      } else if (action === "careers-history") {
        if (!hasRecruitingAccess()) return;
        hrSelectedCandidateId = id || hrSelectedCandidateId;
        currentRecruitingView = "history";
        renderPortal();
      } else if (action === "careers-documents") {
        if (!hasRecruitingAccess()) return;
        hrSelectedCandidateId = id || hrSelectedCandidateId;
        currentRecruitingView = "documents";
        renderPortal();
      } else if (action === "careers-prepare-offer" || action === "careers-prepare-hire-offer") {
        openRecruitingOfferComposer(id || hrSelectedCandidateId, action === "careers-prepare-hire-offer");
      } else if (action === "careers-approved-offer") {
        if(!canManageHrRecords())return;
        openDialog({id:"career-approved-offer",title:"Submit employment terms",subtitle:"Use the approved local employment terms",body:`<form id="careerApprovedOfferForm"><input type="hidden" name="candidateId" value="${escapeHtml(id||hrSelectedCandidateId)}"><input type="hidden" name="revision" value="${escapeHtml(selectedRecruitingCandidate()?.updated_at||"")}"><input type="hidden" name="reference">
          <details><summary>Use a published Document Creator agreement</summary>${rfField("templateId","Agreement record ID")}${rfAction("agreement","Load agreement text")}</details>
          ${rfField("pay","Base pay including currency and frequency","","text","required")}<label class="hr-field"><span>Reviewed offer text</span><textarea class="hr-textarea" name="approvedOfferText" required minlength="100" maxlength="24000"></textarea></label><label class="hr-field"><span>Acceptance deadline</span><input type="date" name="acceptanceDeadline" class="hr-input" required></label><label class="hr-field"><span>Employment start date</span><input type="date" name="startDate" class="hr-input" required></label><label><input type="checkbox" name="approved" required> I have verified the applicable jurisdiction, candidate and employment terms. Submit the exact terms for independent approval.</label></form>`,footer:'<button class="ghost-button" type="button" data-action="close-dialog">Cancel</button><button type="submit" form="careerApprovedOfferForm" class="primary-button">Submit for review</button>'});
      } else if (action === "careers-issue-offer") {
        if(!activeOfferComposer||!canManageHrRecords()||!activeOfferComposer.validate())return;
        if(!window.confirm("Confirm that this New York offer has been reviewed and is approved for the selected candidate. Submit the exact terms for independent HR approval?"))return;
        post("CAREERS_ISSUE_OFFER",{action:"SUBMIT",revision:portalState.hr.recruiting.candidates.find(c=>c.id===activeOfferComposer.candidateId)?.updated_at,candidateId:activeOfferComposer.candidateId,offerDetails:activeOfferComposer.getData(),approvedOfferText:activeOfferComposer.getOfferText(),approved:true});
      } else if (action === "careers-use-offer") {
        if (!activeOfferComposer || !hasRecruitingAccess() || !canManageHrRecords() || !activeOfferComposer.validate()) return;
        const { candidateId, returnToHire } = activeOfferComposer;
        recruitingOfferDrafts.set(candidateId, activeOfferComposer.getData());
        closeDialog();
        if (returnToHire) openHireCandidateDialog(candidateId);
        else showToast("Offer details prepared", "The offer is available for this candidate while this session remains open.");
      } else if (action === "careers-retry-hire-automation") {
        if (!hasRecruitingAccess() || !canManageHrRecords()) return;
        openDialog({
          id:"retry-hire-automation", title:"Retry hire automation", subtitle:"Review the previous attempt first",
          body:"<p>Check the automation history before retrying. The previous attempt may have completed even if it was not confirmed. Retrying can run it twice. The saved offer will be used.</p>",
          footer:`<button class="ghost-button" type="button" data-action="close-dialog">Cancel</button><button class="primary-button" type="button" data-action="careers-confirm-hire-retry" data-id="${escapeHtml(id)}">Retry automation</button>`
        });
      } else if (action === "careers-confirm-hire-retry") {
        if (!hasRecruitingAccess() || !canManageHrRecords()) return;
        post("CAREERS_RETRY_HIRE_AUTOMATION", { candidateId:id });
        closeDialog();
      } else if (action === "careers-move-stage") {
        if (!hasRecruitingAccess()) return;
        const candidateId = id || hrSelectedCandidateId;
        const targetStage = element.dataset.stage || "screening";
        if(targetStage==="offer"){return handleAction("careers-approved-offer",element,event);}
        if (targetStage === "hired") { openHireCandidateDialog(candidateId); return; }
        post("CAREERS_MOVE_CANDIDATE_STAGE", { candidateId, targetStage });
        closeDialog();
      } else if (action === "careers-detect-gaps") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_DETECT_HISTORY_GAPS", { candidateId: id || hrSelectedCandidateId });
      } else if (action === "careers-new-history") {
        if (!hasRecruitingAccess()) return;
        openNewHistoryDialog();
      } else if (action === "careers-verify-history") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_VERIFY_HISTORY_SEGMENT", { historySegmentId: id, candidateId: hrSelectedCandidateId });
      } else if (action === "careers-resolve-gap") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_RESOLVE_GAP_REQUEST", { gapId: id, candidateId: hrSelectedCandidateId });
      } else if (action === "careers-request-document") {
        if (!hasRecruitingAccess()) return;
        openDialog({id:"career-request-document",title:"Request applicant document",body:`<form id="careerRequestDocumentForm"><input type="hidden" name="candidateId" value="${escapeHtml(id||recruitingCandidateId(selectedRecruitingCandidate()||{}))}"><label class="hr-field"><span>Document type</span><input class="hr-input" name="documentType" required maxlength="120" placeholder="e.g. CERTIFICATE"></label><label class="hr-field"><span>Document title</span><input class="hr-input" name="title" required maxlength="240" placeholder="e.g. Training certificate"></label></form>`,footer:'<button class="ghost-button" type="button" data-action="close-dialog">Cancel</button><button class="primary-button" type="submit" form="careerRequestDocumentForm">Request</button>'});
      } else if(action==="careers-open-cv"||action==="careers-open-cover"){
        if(!hasRecruitingAccess())return;
        openDialog({id:"career-private-file",title:"Private applicant file",body:'<p>Preparing the temporary download link.</p><a id="careerReviewFileLink" hidden target="_blank" rel="noopener noreferrer">Download</a>'});
        post("CAREERS_OPEN_FILE",{candidateId:id,kind:action==="careers-open-cv"?"CV":"COVER"});
      } else if(action==="careers-open-document-file"){
        if(!hasRecruitingAccess())return;
        const form=$("careerVerifyDocumentForm");
        if(form)post("CAREERS_OPEN_FILE",serializeForm(form));
      } else if (action === "careers-verify-document") {
        if (!hasRecruitingAccess()) return;
        openDialog({
          id:"career-verify-document", title:"Verify document", subtitle:"Record the evidence you reviewed",
          body:`<form id="careerVerifyDocumentForm"><input type="hidden" name="documentId" value="${escapeHtml(id)}"><input type="hidden" name="candidateId" value="${escapeHtml(recruitingCandidateId(selectedRecruitingCandidate()||{}))}"><button class="secondary-button" type="button" data-action="careers-open-document-file">Prepare private download</button> <a id="careerReviewFileLink" hidden target="_blank" rel="noopener noreferrer">Download</a><p>If no file is attached, enter the location or reference for the document you reviewed. Do not enter document numbers.</p><label class="hr-field"><span>Evidence reference</span><input class="hr-input" name="evidenceReference" maxlength="300" placeholder="For example, secure personnel file reference"></label></form>`,
          footer:'<button class="ghost-button" type="button" data-action="close-dialog">Cancel</button><button class="primary-button" type="submit" form="careerVerifyDocumentForm">Verify</button>'
        });
      } else if (action === "careers-create-packet") {
        if (!hasRecruitingAccess()) return;
        const candidate = selectedRecruitingCandidate();
        post("CAREERS_CREATE_DOCUMENT_PACKET", {
          candidateId: id || recruitingCandidateId(candidate || {}),
          email: candidate?.email || ""
        });
      } else if (action === "careers-resend-packet" || action==="careers-open-execution") {
        const candidate=selectedRecruitingCandidate();
        if(!hasRecruitingAccess()||!candidate)return;
        const packet=careerRowsForCandidate(portalState.hr.recruiting.documentPackets,candidate).find(p=>p.id===id);
        if (!packet) return;
        const request={candidateId:recruitingCandidateId(candidate),packetId:id,updatedAt:packet.updated_at};
        if(action==="careers-resend-packet"){
          if(packet.canResend) post("CAREERS_RESEND_DOCUMENT_PACKET",request);
          return;
        }
        openDialog({id:"packet-review",title:packet.title||"Document packet",subtitle:"Recruiting · Applicant Portal",
          body:`<div id="packetReviewDetails" data-packet="${escapeHtml(id)}" data-revision="${escapeHtml(packet.updated_at)}">Loading document status…</div>`});
        const target=$("packetReviewDetails");
        setTimeout(()=>{if(target && target===$("packetReviewDetails") && !target.childElementCount)target.textContent="Review unavailable. Refresh the candidate and try again."},15000);
        post("CAREERS_OPEN_DOCUMENT_EXECUTION",request);
      } else if (action === "careers-open-job") {
        if (!hasRecruitingAccess()) return;
        hrSelectedJobId = id;
        currentRecruitingView = "posting";
        renderPortal();
      } else if (action === "careers-new-job") {
        if (!hasRecruitingAccess()) return;
        hrSelectedJobId = "";
        currentRecruitingView = "posting";
        renderPortal();

      } else if (action === "careers-duplicate-job") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_DUPLICATE_JOB_POSTING", { jobPostingId: recruitingJobId(selectedRecruitingJob() || {}) });
      } else if (action === "careers-start-sra") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_START_SRA_VETTING", { candidateId: id || recruitingCandidateId(selectedRecruitingCandidate() || {}) });
      } else if (action === "careers-new-interview") {
        if (!hasRecruitingAccess()) return;
        openInterview();
      } else if (action === "careers-new-training") {
        if (!hasRecruitingAccess()) return;
        openRecruitingRecordDialog("training");
      } else if (action === "careers-prepare-onboarding") {
        const candidate=selectedRecruitingCandidate();
        if(canManageHrRecords() && String(candidate?.status||"").toUpperCase()==="HIRED")post("CAREERS_PREPARE_ONBOARDING",{candidateId:recruitingCandidateId(candidate)});
      } else if (action === "careers-complete-onboarding") {
        const candidate = selectedRecruitingCandidate();
        if (!canManageHrRecords() || String(candidate?.status || "").toUpperCase() !== "HIRED") return;
        openDialog({
          id: "career-complete-onboarding",
          title: "Complete onboarding",
          subtitle: recordName(candidate),
          body: `<form id="careerCompleteOnboardingForm">
            <input type="hidden" name="candidateId" value="${escapeHtml(recruitingCandidateId(candidate))}">
            <p>Enter the SK-ID from this hire’s SuccessFactors employee record. Completing onboarding grants their assigned staff access.</p>
            <label class="hr-field"><span>Employee SK-ID</span><input class="hr-input" name="skId" value="${escapeHtml(candidate.payload?.staffOnboarding?.skId||"")}" pattern="[A-Za-z]{2}[0-9]{4}" maxlength="6" required></label>
          </form>`,
          footer: '<button class="ghost-button" type="button" data-action="close-dialog">Cancel</button><button class="primary-button" type="submit" form="careerCompleteOnboardingForm">Complete onboarding</button>'
        });
      } else if (action === "careers-edit-onboarding-task") {
        if (!hasRecruitingAccess() || (!canManageHrRecords()&&getProfile()?.successFactorsAccess?.manageRecruiting !== true)) return;
        const task = portalState.hr.recruiting.onboardingTasks.find(item => String(item.id) === id);
        if (!task) return;
        const current = String(task.status || "OPEN").toUpperCase();
        const requiredGate=task.payload?.systemRequired===true;
        const statuses = [...new Set([current, "OPEN", "IN_PROGRESS", "COMPLETE", ...(requiredGate?[]:["CANCELLED"])])];
        openDialog({
          id: "career-edit-onboarding-task",
          title: "Update onboarding task",
          subtitle: task.task_name || "Onboarding task",
          body: `<form id="careerOnboardingForm">
            <input type="hidden" name="id" value="${escapeHtml(task.id)}">
            <label class="hr-field"><span>Status</span><select class="hr-select" name="status">${statuses.map(status => `<option value="${escapeHtml(status)}">${escapeHtml(status.replaceAll("_", " "))}</option>`).join("")}</select></label>
            <label class="hr-field"><span>Assigned to</span><select class="hr-select" name="assignee"><option value="KEEP">Keep current owner</option><option value="RECRUITING">Recruiting team</option>${requiredGate?"":'<option value="EMPLOYEE">Linked hired employee</option>'}</select><small>The employee sees their task after staff access is granted. Recruiting must complete required pre-access tasks.</small></label>
            <label class="hr-field"><span>Review reference / notes</span><textarea class="hr-textarea" name="notes">${escapeHtml(task.payload?.notes||"")}</textarea><small>Required access gates need a verified evidence reference. Do not include sensitive document numbers.</small></label>
          </form>`,
          footer: '<button class="ghost-button" type="button" data-action="close-dialog">Cancel</button><button class="primary-button" type="submit" form="careerOnboardingForm">Save</button>'
        });
      } else if (action === "careers-new-onboarding") {
        if (!hasRecruitingAccess()) return;
        openRecruitingRecordDialog("onboarding");
      } else if (action === "careers-test-integrations") {
        if (!canCheckRecruiting()||readinessTimeout) return;
        element.disabled=true;
        element.textContent="Checking…";
        readinessTimeout=setTimeout(()=>{
          finishReadinessCheck();
          showToast("Check not confirmed","Refresh before running the check again.","warning");
        },30000);
        post("CAREERS_TEST_INTEGRATIONS", { source: "SuccessFactors" });
      } else if (action === "careers-schedule-maintenance") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_SCHEDULE_MAINTENANCE", { settings: portalState.hr.recruiting.settings || {}, source: "SuccessFactors" });
      } else if (action === "careers-dispatch-mail") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_DISPATCH_QUEUED_EMAILS", { limit: 25, source: "SuccessFactors" });
      } else if (action === "careers-sync-mail") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_SYNC_MAILBOX_REPLIES", { limit: 50, source: "SuccessFactors" });
      } else if (action === "careers-export-audit") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_EXPORT_AUDIT", { source: "SuccessFactors", requestedAt: new Date().toISOString() });
      } else if (action === "performance-tab") {
        currentPerformanceView = element.dataset.view || "reports";
        renderPortal();
      } else if (action === "badge-flip") {
        badgeShowBack = !badgeShowBack;
        renderPortal();
      } else if (action === "badge-manual-toggle") {
        badgeManualOpen = !badgeManualOpen;
        renderPortal();
      } else if (action === "badge-clear-override") {
        badgeOverride = {};
        renderPortal();
      } else if (action === "badge-print") {
        const record = badgeRecord();
        post("HR_PRINT_BADGE", { employeeId: hrRecordId(record), badge: record });
        window.print();
      } else if (action === "toggle-dev-tools") {
        devToolsCollapsed = !devToolsCollapsed;
        renderPortal();
      }
    }

    function onDocumentClick(event) {
      if(!event.target.closest("#ecMenu"))$("ecMenu")?.removeAttribute("open");
      if(!event.target.closest(".se-search")&&$("searchResults")?.childNodes.length)closeMobileMenu();
      const destination=event.target.closest("[data-route], [data-action]");
      if(destination && destination.dataset.action !== "select-address") captureEmployeeDraft();
      currentActionElement = event.target.closest("button, [role='button']");
      const actionElement=currentActionElement;
      window.setTimeout(()=>{if(currentActionElement===actionElement) currentActionElement=null;},0);
      const routeTarget = event.target.closest("[data-route]");
      if (routeTarget) {
        const route = routeTarget.dataset.route;
        if(route==="tasks")return EC.handle("tasks");
        setRoute(route);
        if (route === "hr") refreshHrData();
        return;
      }
      const pathTarget = event.target.closest(".nav-item-amadeus[data-path]");
      if (pathTarget) {
        const path = pathTarget.dataset.path;
        closeMobileMenu();
        if (isSafeNavigationPath(path)) requestMasterNavigation(path);
        return;
      }
      const actionTarget = event.target.closest("[data-action]");
      if (actionTarget) handleAction(actionTarget.dataset.action, actionTarget, event);
    }

    function onDocumentInput(event) {
      if(event.target.id==="rfSearch"&&$("rfMatches")){
        const term=event.target.value.trim().toLowerCase();
        const matches=portalState.hr.recruiting.candidates.filter(c=>(currentRecruitingView!=="pool"||c.payload?.talentPoolConsentAt&&!/withdrawn|hired/i.test(c.status))&&
          [recordName(c),c.positionApplied,c.status,c.email,c.applicant_id].join(" ").toLowerCase().includes(term));
        $("rfMatches").innerHTML=rfCandidateRows(matches);return;
      }
      const editingForm=event.target.closest("form"); if(editingForm) editingForm.dataset.sfDirty="true";
      if(editingForm) event.target.dataset.sfDirty="true";
      if (editingForm?.id === "hrEmployeeForm" && ["firstName","lastName","preferredName"].includes(event.target.name)) {
        const display=editingForm.querySelector('[data-derived-full-name="true"]');
        if(display) display.value=editingForm.elements.namedItem("preferredName")?.value || [editingForm.elements.namedItem("firstName")?.value,editingForm.elements.namedItem("lastName")?.value].filter(Boolean).join(" ");
      }
      if (event.target.dataset.fieldName) event.target.name = event.target.dataset.fieldName;
      if (event.target.matches('[data-address-lookup="true"]')) {
        window.clearTimeout(addressLookupTimer);
        const input=event.target, query=String(input.value || "").trim(), results=input.closest("label")?.querySelector(".sf-address-results");
        addressLookupInput=input; addressLookupItems=[]; ++addressLookupSequence;
        if(results)results.innerHTML="";
        if(query.length>=4) {
          const requestId=String(addressLookupSequence);
          addressLookupTimer=window.setTimeout(()=>{
            if (!input.isConnected || requestId !== String(addressLookupSequence)) return;
            const countryName=input.form?.elements.namedItem("homeAddressCountry")?.value || "";
            const country=regionCountryOptions?.find(item=>item.name.toLowerCase()===String(countryName).toLowerCase())?.code || countryName;
            post("HR_ADDRESS_SUGGEST", {query,country,requestId});
          },800);
        }
      }
      if (event.target.id === "globalSearch") {
        updateGlobalSearch(event.target.value);
      } else if (event.target.id === "appSearch") {
        const query = event.target.value.trim().toLowerCase();
        document.querySelectorAll("#applicationGrid .app-tile").forEach(tile => {
          tile.hidden = Boolean(query) && !tile.textContent.toLowerCase().includes(query);
        });
        document.querySelectorAll("#applicationGrid .app-group-section").forEach(section => {
          section.hidden = !section.querySelector(".app-tile:not([hidden])");
        });
      } else if (event.target.id === "directorySearch") {
        directoryQuery = event.target.value;
        const query = directoryQuery.trim().toLowerCase();
        document.querySelectorAll(".data-table .hr-table-row").forEach(row => {
          row.hidden = Boolean(query) && !row.textContent.toLowerCase().includes(query);
        });
      } else if (event.target.id === "hrWorkforceSearch") {
        hrSearchQuery = event.target.value;
        const query = hrSearchQuery.trim().toLowerCase();
        document.querySelectorAll(".data-table .hr-table-row").forEach(row => {
          row.hidden = Boolean(query) && !row.textContent.toLowerCase().includes(query);
        });
      }
    }

    function onDocumentChange(event) {
      if(event.target.name==="person"&&currentHrView==="recruiting"&&currentRecruitingView==="interviews"){
        hrSelectedCandidateId=event.target.value;return renderPortal();
      }
      const jf=event.target.form;
      if(jf?.id==="careerJobForm"&&["base","role"].includes(event.target.name)){
        const fields=jf.elements,base=fields.base.value,roles=orgRolesForBase(base);
        if(event.target.name==="base"){
          fields.role.innerHTML=orgOption("Select position","","")+roles.map(r=>orgOption(r.title,r.role_id,"")).join("");
          fields.location.value=orgCatalog().bases.find(b=>b.code===base)?.name||"";
        }
        const role=roles.find(r=>r.role_id===fields.role.value);
        fields.manager.innerHTML=rfManagerOptions(role,base).map(([v,l])=>orgOption(l,v,"")).join("");
        if(role){
          fields.department.value=orgCatalog().departments.find(d=>d.id===role.department_id)?.name||role.department_code||"";
          if(!fields.title.value)fields.title.value=role.title;
          const docs=JSON.stringify(orgRoleRequirement(role.role_id)?.required_documents||[]).toUpperCase();
          for(const k of ["SRA","DGR","TRAINING","UNIFORM","DRIVING"])fields[k].checked=docs.includes(k);
        }
      }
      if(event.target.id==="ecDate")return EC.dateChange(event.target.value);
      if(event.target.id==="ecCandidate"){hrSelectedCandidateId=event.target.value;return renderPortal();}
      const editingForm=event.target.closest("form"); if(editingForm) editingForm.dataset.sfDirty="true";
      if(editingForm) event.target.dataset.sfDirty="true";
      if (event.target.dataset.fieldName) event.target.name = event.target.dataset.fieldName;
      if (editingForm?.id === "hrEmployeeForm" && event.target.closest("#orgProvisionCard")) captureEmployeeDraft();
      if (event.target.id === "badgeEmployeeSelect") {
        badgeSelectedId = event.target.value;
        hrSelectedEmployeeId = event.target.value || hrSelectedEmployeeId;
        badgeOverride = {};
        badgeShowBack = false;
        renderPortal();
      } else if (event.target.id === "accessEmployeeSelect") {
        hrSelectedEmployeeId = event.target.value;
        renderPortal();
      } else if (event.target.id === "orgCountrySelect") {
        syncOrgProvisionForm("country");
      } else if (event.target.id === "orgBaseSelect") {
        syncOrgProvisionForm("base");
      } else if (event.target.id === "orgDepartmentSelect") {
        syncOrgProvisionForm("department");
      } else if (event.target.id === "orgRoleSelect") {
        syncOrgProvisionForm("role");
      } else if (event.target.id === "orgManagerSelect") {
        syncOrgProvisionForm("manager");
      }
    }

    function onDocumentSubmit(event) {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      event.preventDefault();
      currentActionElement = event.submitter || [...document.querySelectorAll("[form]")].find(node=>node.getAttribute("form")===form.id) || form.querySelector('button[type="submit"]');
      const actionElement=currentActionElement;
      window.setTimeout(()=>{if(currentActionElement===actionElement) currentActionElement=null;},0);
      if(form.id==="ecForm")return EC.submit(form);
      if (form.id === "profileSelfServiceForm") {
        const payload = serializeForm(form);
        editableProfileFields.filter(field => field.sensitive && !payload[field.key]).forEach(field => delete payload[field.key]);
        post("INTRANET_PROFILE_SAVE", { profile: payload });
        showToast("Saving profile", "Your changes were sent for validation.");
      } else if (form.id === "hrEmployeeForm") {
        if (!canManageHrRecords()) return;
        captureEmployeeDraft();
        const draftKey=hrEmployeeDraftMode?"__new__":String(form.elements.namedItem("recordId")?.value || hrSelectedEmployeeId);
        const item = { ...(hrEmployeeDrafts.get(draftKey) || {}), ...(hrEmployeeDraftMode ? serializeForm(form) : {}) };
        const recordId = form.elements.namedItem("recordId")?.value || hrSelectedEmployeeId || "";
        delete item.recordId;
        if(!hrEmployeeDraftMode&&item.roleId&&item.baseCode){
          if(!$("orgProvisionCard")){currentHrEmployeeTab="employment";renderPortal();}
          return EC.handle("assignment");
        }
        if (!hrEmployeeDraftMode && !Object.keys(item).length) return;
        pendingEmployeeSave={key:draftKey,values:{...item}};
        post("HR_STAFF_SAVE", { item: { ...item, ...(recordId ? { id: recordId } : {}) }, isNew: hrEmployeeDraftMode });
        showToast("Saving employee", "The employee record was sent to the HR backend.");
      } else if (form.id === "careerApprovedOfferForm") {
        const item=serializeForm(form);
        if(!form.querySelector('[name="approved"]').checked)return;
        post("CAREERS_ISSUE_OFFER",{...item,action:"SUBMIT",approved:true});
      } else if(form.id==="rfApproval"){
        post("CAREERS_ISSUE_OFFER",{...serializeForm(form),action:"APPROVE",approved:true});
      } else if (form.id === "careerHireForm") {
        if (!hasRecruitingAccess() || !canManageHrRecords()) return;
        const hire = serializeForm(form);
        post("CAREERS_MOVE_CANDIDATE_STAGE", { candidateId:hire.candidateId, targetStage:"hired", exceptionReference:hire.exceptionReference, offerDetails:recruitingOfferDrafts.get(String(hire.candidateId)) || null });
        showToast("Creating staff account", "The hire is being processed.");
      } else if (form.id === "candidateForm") {
        if (!hasRecruitingAccess()) return;
        const candidate = serializeForm(form);
        post("CAREERS_SAVE_CANDIDATE", { item: candidate });
        showToast("Saving candidate", "The candidate record was sent to the recruiting backend.");
      } else if (form.id === "careerJobForm") {
        if (!hasRecruitingAccess()) return;
        const item = serializeForm(form);
        if (!item.id) delete item.id;
        item.action=event.submitter?.value==="SUBMIT"?"SUBMIT":"SAVE";
        if(item.publishAt)item.publishAt=new Date(item.publishAt).toISOString();
        post("CAREERS_SAVE_JOB_POSTING", { item });
        showToast("Saving posting", "The vacancy record was sent to the recruiting backend.");
      } else if (form.id === "careerHistoryForm") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_SAVE_HISTORY_SEGMENT", { item: serializeForm(form) });
        showToast("Saving history", "The 5-year history segment was sent for validation.");
      } else if (form.id === "careerInterviewForm") {
        if (!hasRecruitingAccess()) return;
        const item=serializeForm(form);
        if(!item.scheduledAt||localMinute(item.scheduledAt)!==item.scheduledAt)return showToast("Invalid local time","Select an available time in this time zone.","warning");
        item.scheduledAt=new Date(item.scheduledAt).toISOString();
        post("CAREERS_SAVE_INTERVIEW",{item});
      } else if (form.id === "careerTrainingForm") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_SAVE_TRAINING_RECORD", { item: serializeForm(form) });
      } else if (form.id === "careerCompleteOnboardingForm") {
        if (!canManageHrRecords()) return;
        const item = serializeForm(form);
        post("CAREERS_COMPLETE_ONBOARDING", { candidateId: item.candidateId, skId: item.skId.toUpperCase() });
      } else if (form.id === "careerOnboardingForm") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_SAVE_ONBOARDING_TASK", { item: serializeForm(form) });
      } else if(form.id==="careerRequestDocumentForm"){
        if(!hasRecruitingAccess())return;
        post("CAREERS_DOCUMENT_UPLOAD_REQUEST",serializeForm(form));
      } else if (form.id === "careerVerifyDocumentForm") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_VERIFY_DOCUMENT", serializeForm(form));
      } else if (form.id === "careerSettingsForm") {
        if (!hasRecruitingAccess()) return;
        post("CAREERS_SAVE_SETTINGS", { item: serializeForm(form) });
        showToast("Saving settings", "Recruiting settings were sent to the backend.");
      } else if (form.id === "badgeManualForm") {
        badgeOverride = serializeForm(form);
        renderPortal();
        showToast("Preview updated", "Manual badge values are active for this preview.");
      }
    }

    function onDocumentKeydown(event) {
      if(event.target.id==="globalSearch"&&event.key==="Enter"){
        event.preventDefault();$("searchResults")?.querySelector("button")?.click();return;
      }
      if ((event.ctrlKey || event.metaKey) && ["k","/"].includes(event.key.toLowerCase())&&!activeDialogId) {
        event.preventDefault();
        if (!portalState.connected) return;
        mobileSearchOpen = true;
        renderPortal();
        requestAnimationFrame(() => $("globalSearch")?.focus());
        return;
      }
      if (event.key === "Escape") {
        if (activeDialogId) {
          closeDialog();
          return;
        }
        if (notificationsOpen || profileOpen || mobileSearchOpen) {
          closeShellPopovers();
          renderPortal();
        }
        closeMobileMenu();
      }
      const actionable = event.target.closest?.('[role="button"][data-action], .hr-table-row[data-action], .hr-pipeline-card[data-action]');
      if (actionable && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        actionable.click();
      }
    }

    /* =========================================================
       SuccessFactors embed startup
       RIAINTRA header/footer are owned by the outer Wix/master page.
       ========================================================= */
    function initializePortal() {
      window.addEventListener("message", onParentMessage);

      window.addEventListener("hashchange", () => {
        parseRoute();
        EC.entered(currentView);
        renderPortal();
      });

      document.addEventListener("click", onDocumentClick);
      document.addEventListener("input", onDocumentInput);
      document.addEventListener("change", onDocumentChange);
      document.addEventListener("submit", onDocumentSubmit);
      document.addEventListener("keydown", onDocumentKeydown);

      parseRoute();
      renderPortal();
      scheduleWorkspaceTimeout();

      post("SKANDI_MASTER_CONFIG_REQUEST", { requestedAt: new Date().toISOString(), component: "SUCCESSFACTORS" });
      post("MASTER_NAVIGATION_REQUEST", { requestedAt: new Date().toISOString(), component: "SUCCESSFACTORS" });
      post("SKANDI_PRESENTATION_READY", { requestedAt: new Date().toISOString(), component: "SUCCESSFACTORS" });

      post("INTRANET_READY", {
        requestedAt: new Date().toISOString(),
        capabilities: [
          "employee-profile",
          "directory",
          "hr-admin",
          "recruiting",
          "badge-control",
          "organization-auto-provision"
        ]
      });

      // Compatibility with the full SuccessFactors HR page-code contract.
      scheduleHrReady();
    }

    initializePortal();

