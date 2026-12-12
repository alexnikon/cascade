/**
 * Shared session and authentication methods for both frontend entries.
 * Methods intentionally operate on the Vue instance passed as this.
 */
export const authMethods = {
    blurAuthField() {
      this._authFocusSequence = (this._authFocusSequence || 0) + 1;
      const input = document.activeElement;
      if (input && ['login-username', 'login-password', 'totp-code'].includes(input.id)) input.blur();
    },
    focusLoginField() {
      if (this.$options?.componentAuth) return;
      const step = this.totpRequired;
      const sequence = this._authFocusSequence = (this._authFocusSequence || 0) + 1;
      this.$nextTick(() => {
        if (this.authenticated !== false || this.totpRequired !== step || sequence !== this._authFocusSequence) return;
        const input = this.totpRequired ? this.$refs.loginTOTP : this.$refs.loginUsername;
        if (input) input.focus({ preventScroll: true });
      });
    },
    // Keep feedback visible for at least one second while the request runs.
async _loginRequestWithDelay(request) {
      const [result] = await Promise.allSettled([
        Promise.resolve().then(request),
        new Promise(resolve => setTimeout(resolve, 1000)),
      ]);
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    },

async login() {
      if (this.authenticating) return;
      const usernameInput = document.getElementById('login-username');
      const passwordInput = document.getElementById('login-password');
      if (usernameInput) this.username = usernameInput.value.trim();
      if (passwordInput) this.password = passwordInput.value;
      if (!this.username || !this.password) return;

      this.authenticating = true;
      try {
        const res = await this._loginRequestWithDelay(() => this.api.createSession({
          username: this.username,
          password: this.password,
        }));
        if (res && res.totp_required) {
          this.blurAuthField();
          this.lastAutoTOTP = '';
          this.totpRequired = true;
          this.totpCode = '';
          return;
        }
        await this._onLoginSuccess();
      } catch (err) {
        this.showToast(err.message || err.toString(), 'error');
      } finally {
        this.authenticating = false;
        this.password = '';
      }
    },

    backToLogin() {
      if (this.authenticating) return;
      this.blurAuthField();
      this.totpCode = '';
      this.lastAutoTOTP = '';
      this.totpRequired = false;
    },

    onTOTPInput(event) {
      this.totpCode = event.target.value;
      if (!/^\d{6}$/.test(this.totpCode)) {
        this.lastAutoTOTP = '';
        return;
      }
      if (!this.totpRequired || this.authenticating || this.lastAutoTOTP === this.totpCode) return;
      this.lastAutoTOTP = this.totpCode;
      this.loginStep2();
    },

    // Step 2: submit TOTP code after password was accepted.

async loginStep2() {
      if (!/^\d{6}$/.test(this.totpCode) || this.authenticating) return;
      this.authenticating = true;
      try {
        await this._loginRequestWithDelay(() => this.api.verifyTOTP({ code: this.totpCode }));
        await this._onLoginSuccess();
      } catch (err) {
        this.showToast(err.message || err.toString(), 'error');
      } finally {
        this.authenticating = false;
      }
    },

    // Called after a successful full authentication (steps 1 or 2).

async _onLoginSuccess() {
      const session = await this.api.getSession();
      if (!session.authenticated) throw new Error('Unable to confirm the authenticated session. Please try again.');
      this.api._authGeneration = (this.api._authGeneration || 0) + 1;
      this.blurAuthField();
      this.authenticated = true;
      this.totpRequired = false;
      this.totpCode = '';
      this.lastAutoTOTP = '';
      this.requiresPassword = session.requiresPassword;
      this.startSessionData();
      if (this.activePage === 'gateways') {
        this.loadGateways();
        this.loadGatewayGroups();
        this.loadSystemInterfaces();
      }
      if (this.activePage === 'settings') {
        this.loadActiveSessions();
        this.loadDomainAliasDNS();
      }
    },

async restoreSession() {
      if (this.authenticated !== null || this._sessionRestorePending) return;
      this._sessionRestorePending = true;
      this.sessionError = '';
      try {
        const session = await this.api.getSession();
        this.requiresPassword = session.requiresPassword;
        this.showFirstRunSetup = !session.requiresPassword;
        this.totpRequired = !session.authenticated && session.totp_pending === true;
        if (this.totpRequired) this.username = session.username || '';
        this.authenticated = session.authenticated;
        if (session.authenticated && !this.showFirstRunSetup) this.startSessionData();
      } catch (err) {
        this.sessionError = err.message || String(err);
      } finally {
        this._sessionRestorePending = false;
      }
    },

startSessionData() {
      this.startResourcePoller?.();
      this.loadTunnelInterfaces().then(() => {
        if (!this.activeInterfaceId) this.refreshAllPeers();
      }).catch(console.error);
      this.loadSettings();
      this.loadClientGroups();
      this.loadUsers();
      this.loadCurrentUser();
      this.loadRemotes();
      this.loadDashboard();
      this.metricsStartPoller();
    },

clearAuthentication() {
      this.stopDiagnostics?.();
      this.api._authGeneration = (this.api._authGeneration || 0) + 1;
      this._stopAliasJobPoll?.();
      clearTimeout(this._metricsPeriodSaveTimer);
      this._metricsPeriodSaveTimer = null;
      this.dashResetServerData?.();
      this.stopResourcePoller?.();
      this.api.clearRemote();
      this.activeRemoteId = null;
      this.clientGroups = [];
      this._clientGroupsSequence = (this._clientGroupsSequence || 0) + 1;
      this.authenticated = false;
      this.totpRequired = false;
      this.totpCode = '';
      this.lastAutoTOTP = '';
      this.password = '';
      this.currentUser = null;
      this.activeSessions = [];
      this.activeSessionsError = '';
      this.activeSessionsLoading = false;
      this.activeSessionsSequence = (this.activeSessionsSequence || 0) + 1;
      this.peersPersist = {};
      this.peerRefreshSeq = (this.peerRefreshSeq || 0) + 1;
      this.allPeerRefreshSeq = (this.allPeerRefreshSeq || 0) + 1;
    },

logout(e) {
      e?.preventDefault();
      this.api.deleteSession()
        .then(() => this.clearAuthentication())
        .catch(err => this.showToast(err.message || err.toString(), 'error'));
    },
};
