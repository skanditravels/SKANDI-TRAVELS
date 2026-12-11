const SOURCE = "SKANDI_STAFF_LOGIN";
  const PARENT_SOURCE = "SKANDI_WIX_PARENT";

  const cardWrap = document.getElementById("login-card-wrap");
  const loginForm = document.getElementById("login-form");
  const loginError = document.getElementById("login-error");
  const loginNotice = document.getElementById("login-notice");
  const usernameInput = document.getElementById("login-username");
  const passwordInput = document.getElementById("login-password");
  const loginBtn = document.getElementById("login-submit");
  const forgotBtn = document.getElementById("forgot-password");
  const passwordVisibilityBtn = document.getElementById("password-visibility");
  const passwordFieldGroup = passwordInput.closest(".field-group");
  const passwordLabel = passwordFieldGroup?.querySelector('label[for="login-password"]');
  const formSubtitle = cardWrap?.querySelector(".login-intro");

  const credentials = document.getElementById("credentials-fields");
  const verification = document.getElementById("verification-fields");
  const otpInput = document.getElementById("login-otp");
  const authTitle = document.getElementById("auth-title");
  const authStage = document.getElementById("auth-stage");
  const deviceChoice = document.getElementById("device-choice");
  const trustDevice = document.getElementById("trust-device");
  const legacyTrustNote = document.getElementById("legacy-trust-note");
  const newCode = document.getElementById("request-new-code");
  const accountHelp = document.getElementById("account-help");
  const recovery = document.getElementById("recovery-panel");
  let trustSupported = false;
  let resendSupported = false;
  let resendAt = 0, expiresAt = 0, resendsRemaining = 0;
  const otpTiming = document.getElementById('otp-timing');
  function updateOtpTiming() {
    if (authStep !== 'OTP' || !resendSupported) {otpTiming.textContent='';return;}
    const seconds=Math.max(0,Math.ceil((expiresAt-Date.now())/1000));
    const cooldown=Math.max(0,Math.ceil((resendAt-Date.now())/1000));
    otpTiming.textContent=seconds ? 'Code expires in '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0') : 'Code expired.';
    newCode.disabled=busy||timedOut||cooldown>0||resendsRemaining<=0;
    newCode.textContent=resendsRemaining<=0?'No more codes available':cooldown>0?'Request a new code ('+cooldown+'s)':'Request a new code';
  }
  function applyOtpTiming(payload) {
    resendAt=Date.parse(payload.resendAt)||0;expiresAt=Date.parse(payload.expiresAt)||0;
    resendsRemaining=Number(payload.resendsRemaining)||0;
    updateOtpTiming();
  }
  let requestedTrust = false;
  let requestTimer = null;
  let busy = false;
  let initialized = false;
  let timedOut = false;
  const activeField = () => authStep === "OTP" ? otpInput : passwordInput;
  document.getElementById("copyright-year").textContent = String(new Date().getFullYear());
  const appMain = document.getElementById("app-main");
  const pullIndicator = document.getElementById("pull-refresh");
  const pullLabel = document.getElementById("pull-refresh-label");
  const refreshButton = document.getElementById("refresh-session");
  const mobileView = window.matchMedia("(max-width: 760px)");

  let refreshing = false;
  let refreshRequestId = "";
  let refreshTimer = null;
  let touchStartX = 0;
  let touchStartY = 0;
  let pullDistance = 0;
  let pullEligible = false;
  let isPulling = false;
  let activeRequestId = "";
  let requestSequence = 0;
  let authStep = "CREDENTIALS"; // "CREDENTIALS" | "OTP"
  let verifiedSkId = "";

  function createRequestId(action) {
    requestSequence += 1;
    return action + "-" + Date.now() + "-" + requestSequence;
  }

  function post(type, payload = {}, requestId = "") {
    const message = {
      source: SOURCE,
      type,
      payload,
      timestamp: new Date().toISOString()
    };
    if (requestId) message.requestId = requestId;
    window.parent.postMessage(message, "*");
  }

  function cleanSkId(value) {
    return String(value || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 6);
  }

  function isValidSkId(value) {
    return /^[A-Z]{2}[0-9]{4}$/.test(value);
  }

  function setError(message) {
    loginError.style.display = message ? "block" : "none";
    loginError.textContent = message || "";
  }

  function setNotice(message) {
    loginNotice.style.display = message ? "block" : "none";
    loginNotice.textContent = message || "";
  }

  function setAuthStep(step, maskedEmail = "") {
    authStep = step;
    setError("");
    setNotice("");
    const otp = step === "OTP";
    credentials.hidden = otp;
    verification.hidden = !otp;
    usernameInput.disabled = otp;
    passwordInput.disabled = otp;
    passwordInput.value = "";
    passwordInput.type = "password";
    passwordVisibilityBtn.textContent = "Show";
    passwordVisibilityBtn.setAttribute("aria-pressed","false");
    otpInput.disabled = !otp;
    otpInput.value = "";
    authTitle.textContent = otp ? "Verify your identity" : "Sign in to RIAINTRA";
    authStage.textContent = otp ? "SKANDI GROUP / VERIFICATION" : "SKANDI GROUP / IDENTITY";
    formSubtitle.textContent = otp ? "Enter the security code requested for your registered email." : "Use your SKANDI Group credentials.";
    forgotBtn.textContent = otp ? "Use another SK-ID" : "Forgot your password?";
    newCode.hidden = !otp;
    deviceChoice.hidden = !trustSupported;
    legacyTrustNote.hidden = trustSupported || !initialized;
    document.getElementById("masked-email").textContent = maskedEmail || "Your registered email";
    document.getElementById("trust-summary").textContent = !trustSupported ? "The current service may remember this device." : requestedTrust ? "This private device will be remembered for 30 days after verification." : "This device will not be remembered.";
    if (!otp) {verifiedSkId = "";resendAt=0;expiresAt=0;resendsRemaining=0;newCode.textContent="Request a new code";}
    setBusy(false);
  }

  function setBusy(isBusy, text) {
    busy = Boolean(isBusy);
    const locked = busy || timedOut || !initialized;
    loginBtn.disabled = locked;
    loginBtn.textContent = timedOut ? "Refresh required" : busy ? (text || "Checking…") : authStep === "OTP" ? "Verify identity" : "Sign in";
    loginBtn.setAttribute("aria-busy", String(busy));
    usernameInput.disabled = locked || authStep === "OTP";
    passwordInput.disabled = locked || authStep === "OTP";
    otpInput.disabled = locked || authStep !== "OTP";
    trustDevice.disabled = locked;
    forgotBtn.disabled = locked;
    newCode.disabled = locked;
    accountHelp.disabled = locked;
    passwordVisibilityBtn.disabled = locked;
    updateOtpTiming();
  }

  function beginRequest(action, type, payload, label) {
    activeRequestId = createRequestId(action);
    setBusy(true,label);
    post(type,payload,activeRequestId);
    const id = activeRequestId;
    clearTimeout(requestTimer);
    // A timed-out authentication may still finish in the parent. Do not start another request.
    requestTimer = setTimeout(() => {
      if (activeRequestId !== id) return;
      timedOut = true;
      setBusy(false);
      setNotice("");
      setError("The sign-in service has not responded. Refresh the page before trying again.");
    }, action === "reset" ? 120000 : 35000);
  }
  function finishRequest() {
    clearTimeout(requestTimer);
    requestTimer = null;
    activeRequestId = "";
    timedOut = false;
  }
  function showLoginCard() {
    cardWrap.style.display = "flex";
  }

  function ensureFocusedInputVisible() {
    if (!mobileView.matches) return;
    const focused = document.activeElement;
    if (![usernameInput,passwordInput,otpInput].includes(focused)) return;
    const viewport = appMain.getBoundingClientRect();
    const field = focused.getBoundingClientRect();
    const bottomLimit = viewport.bottom - 20;
    const topLimit = viewport.top + 14;
    if (field.bottom > bottomLimit) appMain.scrollTop += field.bottom - bottomLimit;
    else if (field.top < topLimit) appMain.scrollTop -= topLimit - field.top;
  }

  function syncMobileViewport() {
    if (!mobileView.matches) {
      document.documentElement.style.removeProperty("--app-mobile-height");
      return;
    }
    const height = Math.round(window.visualViewport?.height || window.innerHeight);
    if (Number.isFinite(height) && height > 200) {
      document.documentElement.style.setProperty("--app-mobile-height", height + "px");
    }
    window.requestAnimationFrame(ensureFocusedInputVisible);
  }

  function resetPull() {
    isPulling = false;
    pullEligible = false;
    pullDistance = 0;
    pullIndicator.style.removeProperty("--pull-offset");
    if (!refreshing) {
      pullIndicator.classList.remove("is-pulling", "is-refreshing");
      pullIndicator.setAttribute("aria-hidden", "true");
    }
  }

  function finishRefresh() {
    if (!refreshing) return;
    refreshing = false;
    refreshRequestId = "";
    window.clearTimeout(refreshTimer);
    refreshTimer = null;
    refreshButton.disabled = false;
    pullIndicator.classList.remove("is-refreshing", "is-pulling");
    pullIndicator.setAttribute("aria-hidden", "true");
    pullLabel.textContent = "Pull to refresh";
  }

  function refreshSession() {
    if (timedOut) { window.location.reload(); return; }
    if (refreshing || busy || activeRequestId || authStep !== "CREDENTIALS") return;
    resetPull();
    refreshing = true;
    refreshButton.disabled = true;
    refreshRequestId = createRequestId("refresh");
    pullIndicator.classList.add("is-refreshing");
    pullIndicator.setAttribute("aria-hidden", "false");
    pullLabel.textContent = "Refreshing session...";
    post("STAFF_LOGIN_READY", {}, refreshRequestId);
    refreshTimer = window.setTimeout(function() {
      if (!refreshing) return;
      finishRefresh();
      setNotice("Unable to refresh the session. Try again.");
    }, 12000);
  }

  function touchIsOnControl(target) {
    return !!(target && target.closest && target.closest("input, textarea, select, button, a"));
  }

  appMain.addEventListener("touchstart", function(event) {
    if (!mobileView.matches || event.touches.length !== 1) return;
    resetPull();
    const point = event.touches[0];
    touchStartX = point.clientX;
    touchStartY = point.clientY;
    pullEligible = appMain.scrollTop <= 1 && !refreshing && !loginBtn.disabled &&
      !activeRequestId && !touchIsOnControl(event.target) &&
      document.activeElement !== usernameInput && document.activeElement !== passwordInput && document.activeElement !== otpInput && authStep === "CREDENTIALS";
  }, { passive: true });

  appMain.addEventListener("touchmove", function(event) {
    if (!mobileView.matches || event.touches.length !== 1) return;
    const point = event.touches[0];
    const dy = point.clientY - touchStartY;
    const dx = Math.abs(point.clientX - touchStartX);
    if (pullEligible && dy > 9 && dy > dx * 1.2) {
      isPulling = true;
      pullDistance = Math.min(96, Math.round(dy * .68));
      pullIndicator.style.setProperty("--pull-offset", pullDistance + "px");
      pullIndicator.classList.add("is-pulling");
      pullIndicator.setAttribute("aria-hidden", "false");
      pullLabel.textContent = pullDistance >= 65 ? "Release to refresh" : "Pull to refresh";
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (isPulling) {
      if (event.cancelable) event.preventDefault();
      return;
    }
    const atTop = appMain.scrollTop <= 0 && dy > 0;
    const atBottom = appMain.scrollTop + appMain.clientHeight >= appMain.scrollHeight - 1 && dy < 0;
    if ((atTop || atBottom) && dy > dx * 1.2 && event.cancelable) event.preventDefault();
    if (atBottom && -dy > dx * 1.2 && event.cancelable) event.preventDefault();
  }, { passive: false });

  appMain.addEventListener("touchend", function() {
    const shouldRefresh = isPulling && pullDistance >= 65;
    resetPull();
    if (shouldRefresh) refreshSession();
  }, { passive: true });
  appMain.addEventListener("touchcancel", resetPull, { passive: true });

  refreshButton.addEventListener("click", refreshSession);
  window.addEventListener("resize", syncMobileViewport, { passive: true });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", syncMobileViewport, { passive: true });
  if (mobileView.addEventListener) mobileView.addEventListener("change", syncMobileViewport);
  for (const field of [usernameInput, passwordInput, otpInput]) {
    field.addEventListener("focus", function() {
      window.setTimeout(ensureFocusedInputVisible, 250);
    });
  }

  const brandLogos = Array.from(document.querySelectorAll("[data-master-logo]"));
  function setBrandLogoVisible(logo, visible) {
    logo.hidden = !visible;
    const fallback = document.querySelector('[data-logo-fallback="' + logo.dataset.masterLogo + '"]');
    if (fallback) fallback.hidden = visible;
  }
  for (const logo of brandLogos) {
    logo.addEventListener("load", () => setBrandLogoVisible(logo, true));
    logo.addEventListener("error", () => setBrandLogoVisible(logo, false));
    setBrandLogoVisible(logo, false);
  }
  function applyMasterLogos(brand) {
    const logos = brand?.assets?.logos || {};
    for (const logo of brandLogos) {
      const url = typeof logos[logo.dataset.masterLogo] === "string" ? logos[logo.dataset.masterLogo].trim() : "";
      if (!url) {
        logo.removeAttribute("src");
        setBrandLogoVisible(logo, false);
        continue;
      }
      if (logo.getAttribute("src") !== url || (logo.complete && logo.naturalWidth === 0)) {
        setBrandLogoVisible(logo, false);
        logo.src = url;
      }
      if (logo.complete && logo.naturalWidth > 0) setBrandLogoVisible(logo, true);
    }
  }

  if (passwordVisibilityBtn) {
    passwordVisibilityBtn.addEventListener("click", function() {
      if (authStep !== "CREDENTIALS") return;
      const visible = passwordInput.type === "text";
      passwordInput.type = visible ? "password" : "text";
      passwordVisibilityBtn.textContent = visible ? "Show" : "Hide";
      passwordVisibilityBtn.setAttribute("aria-pressed", String(!visible));
      passwordInput.focus({ preventScroll: true });
    });
  }

  usernameInput.addEventListener("input", function(event) {
    event.target.value = cleanSkId(event.target.value);
  });

  otpInput.addEventListener("input", event => {
    event.target.value = String(event.target.value || "").replace(/\D/g,"").slice(0,6);
    otpInput.removeAttribute("aria-invalid");
  });
  usernameInput.addEventListener("input",()=>usernameInput.removeAttribute("aria-invalid"));
  passwordInput.addEventListener("input",()=>passwordInput.removeAttribute("aria-invalid"));
  function resetPassword() {
    if (busy || timedOut || !initialized) return;
    recovery.hidden = true;
    loginForm.hidden = false;
    setAuthStep("CREDENTIALS");
    setNotice("Opening password reset…");
    beginRequest("reset","STAFF_FORGOT_PASSWORD",{},"Opening…");
  }
  forgotBtn.addEventListener("click",()=> {
    if (busy || timedOut) return;
    if (authStep === "OTP") {
      setAuthStep("CREDENTIALS");usernameInput.value="";usernameInput.focus();
    } else resetPassword();
  });
  newCode.addEventListener("click",()=> {
    if (busy || timedOut) return;
    if (resendSupported) {
      if (newCode.disabled) return;
      beginRequest("resend","STAFF_OTP_RESEND",{},"Requesting code…");
      return;
    }
    setAuthStep("CREDENTIALS");
    setNotice("Re-enter your password to request a new verification code.");
    passwordInput.focus();
  });
  accountHelp.addEventListener("click",()=> {
    if (busy || timedOut) return;
    loginForm.hidden = true;
    recovery.hidden = false;
    document.getElementById("recovery-title").focus();
  });
  document.getElementById("recovery-reset").addEventListener("click",resetPassword);
  document.getElementById("recovery-back").addEventListener("click",()=> {
    recovery.hidden = true;loginForm.hidden = false;activeField().focus();
  });
  loginForm.addEventListener("submit", event => {
    event.preventDefault();
    if (busy || timedOut || !initialized || activeRequestId) return;
    finishRefresh();setError("");setNotice("");
    if (authStep === "CREDENTIALS") {
      const skId = cleanSkId(usernameInput.value), password = String(passwordInput.value || "");
      usernameInput.value = skId;
      if (!isValidSkId(skId)) {setError("Enter a valid SK-ID: two letters followed by four digits.");usernameInput.setAttribute("aria-invalid","true");usernameInput.focus();return;}
      if (!password.trim()) {setError("Enter your password.");passwordInput.setAttribute("aria-invalid","true");passwordInput.focus();return;}
      requestedTrust = trustSupported && trustDevice.checked;
      beginRequest("login","STAFF_LOGIN_REQUEST",{skId,password,trustDevice:requestedTrust},"Signing in…");
      passwordInput.value = "";
    } else {
      const code = otpInput.value.replace(/\D/g,"").slice(0,6);
      if (code.length!==6) {setError("Enter the six-digit verification code.");otpInput.setAttribute("aria-invalid","true");otpInput.focus();return;}
      beginRequest("otp_verify","STAFF_OTP_VERIFY",{skId:verifiedSkId,code},"Verifying…");
      otpInput.value = "";
    }
  });

  window.addEventListener("message", function(event) {
    let data = event.data;
    if (typeof data === "string") {
      try { data = JSON.parse(data); } catch (_) { return; }
    }
    if (!data || event.source !== window.parent) return;
    if (data.source !== PARENT_SOURCE) return;

    const payload = data.payload || {};

    if (data.type === "SKANDI_MASTER_CONFIG") {
      applyMasterLogos(payload.brand);
      return;
    }

    if (data.type === "STAFF_LOGIN_NOTICE" && (!initialized || data.requestId === refreshRequestId)) {
      initialized = true;
      trustSupported = payload.deviceTrustChoice === true;
      resendSupported = payload.otpResend === true;
      deviceChoice.hidden = !trustSupported;
      legacyTrustNote.hidden = trustSupported;
      setBusy(false);
    }
    if (data.requestId && data.requestId !== activeRequestId && data.requestId !== refreshRequestId) return;
    if (!data.requestId && activeRequestId) return;

    if (refreshing && data.requestId === refreshRequestId &&
        (data.type === "STAFF_LOGIN_OK" || data.type === "STAFF_LOGIN_ERROR" || data.type === "STAFF_LOGIN_NOTICE")) {
      finishRefresh();
    }

    if (data.type === "STAFF_LOGIN_PROGRESS") {
      showLoginCard();
      setError("");
      setNotice(payload.message || "Working...");
      setBusy(true, "Please wait...");
      return;
    }

    if (data.type === "STAFF_OTP_REQUIRED") {
      if (authStep !== "CREDENTIALS" || !activeRequestId || data.requestId !== activeRequestId || !activeRequestId.startsWith("login-")) return;
      const submittedSkId = cleanSkId(usernameInput.value);
      if (!isValidSkId(submittedSkId) || (payload.skId && cleanSkId(payload.skId) !== submittedSkId)) return;
      showLoginCard();
      finishRequest();
      verifiedSkId = submittedSkId;
      setAuthStep("OTP", payload.maskedEmail || "");
      applyOtpTiming(payload);
      if (!mobileView.matches) otpInput.focus();
      return;
    }

    if (data.type === "STAFF_OTP_RESENT") {
      if (authStep !== "OTP" || !activeRequestId.startsWith("resend-")) return;
      finishRequest();setAuthStep("OTP",payload.maskedEmail||"");applyOtpTiming(payload);
      setNotice("A new code was requested. Only the latest code is valid.");
      if (!mobileView.matches) otpInput.focus();return;
    }
    if (data.type === "STAFF_LOGIN_OK") {
      showLoginCard();
      setError("");
      finishRequest();
      passwordInput.value = "";otpInput.value = "";
      credentials.hidden = true;verification.hidden = true;
      authTitle.textContent = "Access confirmed";
      authStage.textContent = "SKANDI GROUP / WORKPLACE";
      formSubtitle.textContent = "Opening your authorized workspace.";
      setNotice(payload.message || "Signed in. Opening RIAINTRA...");
      setBusy(true, "Opening RIAINTRA…");
      requestTimer = setTimeout(()=>{timedOut=true;setBusy(false);setError("The workspace has not opened. Refresh the page to sign in again.");},20000);
      return;
    }

    if (data.type === "STAFF_LOGIN_ERROR") {
      showLoginCard();
      setNotice("");
      setError(payload.message || "Login failed.");
      if (payload.resendAt) resendAt=Date.parse(payload.resendAt)||resendAt;
      finishRequest();
      setBusy(false);
      if (!mobileView.matches) activeField().focus();
      return;
    }

    if (data.type === "STAFF_LOGIN_NOTICE") {
      showLoginCard();
      setError("");
      const message = payload.message || "";
      const initialNotice = "Enter your SK-ID and password to sign in. Your session ends after 30 minutes of inactivity.";
      setNotice(message === "Secure staff login ready." || message === initialNotice ? "" : message);
      finishRequest();
      setBusy(false);
      return;
    }
  });

  setAuthStep("CREDENTIALS");
  setBusy(false);
  setInterval(updateOtpTiming,1000);
  syncMobileViewport();
  post("MASTER_CONFIG_REQUEST", { context:"riaintra-login" });
  post("STAFF_LOGIN_READY", {});
  setTimeout(()=>{if(!initialized){timedOut=true;setBusy(false);setError("The sign-in service is unavailable. Refresh the page to retry.");}},15000);
