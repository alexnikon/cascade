/**
 * Aliases feature methods for the Vue 2 application.
 * Methods intentionally operate on the Vue instance passed as this.
 */
export const aliasMethods = {
async loadClientGroups() {
      const sequence = this._clientGroupsSequence = (this._clientGroupsSequence || 0) + 1;
      const isCurrent = () => sequence === this._clientGroupsSequence;
      try {
        const res = await this.api.getClientGroups();
        if (isCurrent()) this.clientGroups = res.groups || [];
      } catch (err) {
        if (!isCurrent()) return;
        console.error('loadClientGroups error:', err);
        this.clientGroups = [];
      }
    },

defaultGroupId() {
      const g = this.clientGroups.find(g => g.name === 'default');
      return g ? g.id : '';
    },

    // Creates a new client group from the quick-create dialog.

async createInlineClientGroup() {
      const name = this.inlineGroupInput.trim();
      if (!name) return;

      // Basic validation: letters, digits, hyphens, underscores; must start with letter
      if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,62}$/.test(name)) {
        this.showToast('Invalid name: start with a letter, only letters/digits/-/_', 'error');
        return;
      }

      // Check if already exists
      const existing = this.clientGroups.find(g => g.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        this.showToast(`Group "${name}" already exists`, 'error');
        this.peerCreateGroupId = existing.id;
        this.inlineGroupShowQuick = false;
        this.inlineGroupInput = '';
        return;
      }

      try {
        const res = await this.api.createClientGroup({ name });
        await this.loadClientGroups();
        const created = this.clientGroups.find(g => g.id === res.id || g.name === name);
        if (created) {
          this.peerCreateGroupId = created.id;
          this.inlineGroupShowQuick = false;
        }
        this.inlineGroupInput = '';
        this.showToast(`Group "${name}" created`);
      } catch (err) {
        this.showToast(`Failed to create group: ${err.message}`, 'error');
      }
    },

_resetAliasCreate() {
      this.aliasCreate = {
        name: '', description: '', type: 'network', entries: '', ipsetEntries: '', memberIds: [],
        genSource: 'country', genCountry: '', genAsn: '', genAsnList: '',
        autoRefreshEnabled: false, autoRefreshDays: 7,
        file: null, rateDown: 0, rateUp: 0,
      };
    },

    // Return only host/network aliases (candidates for group membership).

_aliasGroupCandidates() {
      return this.aliases.filter(a => a.type === 'host' || a.type === 'network');
    },

    // Return only port aliases (candidates for port-group membership).

_portAliasCandidates() {
      return this.aliases.filter(a => a.type === 'port');
    },

    // Return port and port-group aliases for firewall rule port selectors.

_portAliasOptions() {
      return this.aliases.filter(a => a.type === 'port' || a.type === 'port-group');
    },

    // ── Domain aliases ────────────────────────────────────────────────────────
    // Runtime state (counts, timestamps, resolver errors) lives in memory on the
    // server and arrives on the alias object as `domainStatus`. It is never
    // persisted, so it can be absent right after creation.

_domainStatusLabel(alias) {
      const st = alias && alias.domainStatus;
      if (!st) return { text: 'Starting…', tone: 'muted' };
      if (st.suffixCount && !Object.values(st.dnsProxy || {}).some(s => s.ready)) return { text: 'Needs Cascade DNS', tone: 'muted' };
      if (st.suffixCount && !st.exactCount && !st.ipv4Count && !st.ipv6Count) return { text: 'Waiting for client DNS', tone: 'muted' };
      if (st.lastError) return { text: 'DNS error', tone: 'error' };
      if (!st.lastUpdate) return { text: 'Resolving…', tone: 'muted' };
      return { text: 'Healthy', tone: 'ok' };
    },

    // Local-time formatting for lastUpdate / nextUpdate; '—' when unset.

_domainTime(value) {
      if (!value) return '—';
      const d = new Date(value);
      return isNaN(d.getTime()) ? '—' : d.toLocaleTimeString();
    },

toggleDomainDetails(alias) {
      this.aliasDomainOpenId = this.aliasDomainOpenId === alias.id ? '' : alias.id;
    },

    // Manual refresh. The endpoint returns 204 as soon as the resolver is woken,
    // so poll the alias list briefly to pick up the new counts.

async refreshDomainAlias(alias) {
      if (this.aliasRefreshingId) return;
      this.aliasRefreshingId = alias.id;
      try {
        await this.api.refreshAlias({ id: alias.id });
        const before = alias.domainStatus ? alias.domainStatus.lastUpdate : '';
        for (let i = 0; i < 10; i++) {
          await new Promise(r => setTimeout(r, 600));
          await this.loadAliases();
          const cur = this.aliases.find(a => a.id === alias.id);
          if (cur && cur.domainStatus && cur.domainStatus.lastUpdate !== before) break;
        }
        const cur = this.aliases.find(a => a.id === alias.id);
        if (cur && cur.domainStatus && cur.domainStatus.lastError) {
          this.showToast(`Refreshed with errors: ${cur.domainStatus.lastError}`, 'error');
        } else {
          this.showToast('Domains re-resolved', 'success');
        }
      } catch (err) {
        this.showToast(err.message || 'Refresh failed', 'error');
      } finally {
        this.aliasRefreshingId = '';
      }
    },

async createAlias() {
      try {
        const data = { name: this.aliasCreate.name, description: this.aliasCreate.description, type: this.aliasCreate.type };
        if (data.type === 'host' || data.type === 'network') {
          data.entries = this.aliasCreate.entries.split('\n').map(l => l.trim()).filter(Boolean);
        }
        if (data.type === 'port' || data.type === 'domain') {
          data.entries = this.aliasCreate.entries.split('\n').map(l => l.trim()).filter(Boolean);
        }
        if (data.type === 'group' || data.type === 'port-group') {
          data.memberIds = this.aliasCreate.memberIds;
        }
        if (data.type === 'client-group') {
          data.rateDown = this.aliasCreate.rateDown || 0;
          data.rateUp = this.aliasCreate.rateUp || 0;
        }
        // Preserve ipsetEntries, file, and genOpts before resetting the form.
        const ipsetText = this.aliasCreate.ipsetEntries.trim();
        const uploadFile = this.aliasCreate.file;
        const genOpts = data.type === 'ipset' ? this._aliasGenerationOptions(this.aliasCreate) : null;

        const res = await this.api.createAlias(data);
        const created = res.alias || res; // The server returns { alias: {...} }.
        this.showAliasCreate = false;
        this._resetAliasCreate();
        await this.loadAliases();

        // For ipset, upload content with manual input taking precedence over a file.
        if (created.type === 'ipset' && ipsetText) {
          try {
            const result = await this.api.uploadAliasFile({ id: created.id, text: ipsetText });
            await this.loadAliases();
            const count = result && result.entryCount ? result.entryCount : '?';
            this.showToast(`Alias created — ${count} entries loaded`, 'success');
          } catch (err) {
            this.showToast(`Alias created, but entries upload failed: ${err.message}`, 'error');
          }
        } else if (created.type === 'ipset' && uploadFile) {
          try {
            const text = await uploadFile.text();
            const result = await this.api.uploadAliasFile({ id: created.id, text });
            await this.loadAliases();
            const count = result && result.entryCount ? result.entryCount : '?';
            this.showToast(`Alias created — ${count} entries uploaded from ${uploadFile.name}`, 'success');
          } catch (err) {
            this.showToast(`Alias created, but file upload failed: ${err.message}`, 'error');
          }
        } else {
          if (created.type === 'client-group') await this.loadClientGroups();
          this.showToast('Alias created', 'success');
        }

        // Auto-generate when the alias is an ipset with a configured source.
        if (created.type === 'ipset' && !ipsetText && !uploadFile && genOpts) {
          await this._startAliasGenerate(created.id, genOpts);
        }
      } catch (err) {
        this.showToast(err.message || 'Failed to create alias', 'error');
      }
    },

    // ── Country picker helpers ────────────────────────────────────────────────

openCountryPicker(form) {
      this.countryPickerForm = form;
      const code = form === 'create' ? this.aliasCreate.genCountry : this.aliasEdit.genCountry;
      const found = code ? this.countries.find(c => c.code === code.toUpperCase()) : null;
      this.countrySearch = found ? found.name + ' (' + found.code + ')' : '';
      this.showCountryDrop = true;
    },

selectCountry(c) {
      if (this.countryPickerForm === 'create') {
        this.aliasCreate.genCountry = c.code;
      } else {
        this.aliasEdit.genCountry = c.code;
      }
      this.countrySearch = c.name + ' (' + c.code + ')';
      this.showCountryDrop = false;
    },

onCountryBlur() {
      // Delay so mousedown on item fires first.
      setTimeout(() => { this.showCountryDrop = false; }, 150);
    },

async openAliasEdit(alias) {
      const hasEntries = alias.type === 'host' || alias.type === 'network' ||
                         alias.type === 'port' || alias.type === 'domain';
      const hasMembers = alias.type === 'group' || alias.type === 'port-group';
      this.aliasEdit = {
        id: alias.id,
        name: alias.name,
        description: alias.description || '',
        type: alias.type,
        entryCount: alias.entryCount || 0,
        generatorOpts: alias.generatorOpts || null,
        autoRefreshEnabled: alias.autoRefresh?.enabled || false,
        autoRefreshDays: alias.autoRefresh?.days || 7,
        entries: hasEntries ? (alias.entries || []).join('\n') : '',
        ipsetEntries: '',
        ipsetEntriesLoading: false,
        ipsetEntriesLoaded: false,
        memberIds: hasMembers ? [...(alias.memberIds || [])] : [],
        genSource: alias.generatorOpts?.asnList ? 'asn-list' : alias.generatorOpts?.asn ? 'asn' : 'country',
        genCountry: alias.generatorOpts?.country || '',
        genAsn: alias.generatorOpts?.asn || '',
        genAsnList: alias.generatorOpts?.asnList || '',
        rateDown: alias.rateDown || 0,
        rateUp: alias.rateUp || 0,
      };
      // Pre-fill country picker display if country was saved.
      const code = this.aliasEdit.genCountry;
      const found = code ? this.countries.find(c => c.code === code.toUpperCase()) : null;
      this.countrySearch = found ? found.name + ' (' + found.code + ')' : '';
      this.showAliasEdit = true;

      // For small manually-entered ipsets: pre-populate textarea from kernel.
      // Criteria: no generatorOpts (not generated) AND entryCount <= 200.
      if (alias.type === 'ipset' && !alias.generatorOpts && alias.entryCount <= 200) {
        this.aliasEdit.ipsetEntriesLoading = true;
        try {
          const res = await this.api.getAliasEntries({ id: alias.id });
          this.aliasEdit.ipsetEntries = (res.entries || []).join('\n');
          this.aliasEdit.ipsetEntriesLoaded = true;
        } catch (e) {
          this.aliasEdit.ipsetEntries = '';
        } finally {
          this.aliasEdit.ipsetEntriesLoading = false;
        }
      }
    },

async saveAliasEdit() {
      try {
        const form = this.aliasEdit;
        const data = { id: form.id, name: form.name, description: form.description };
        if (this.aliasEdit.type === 'host' || this.aliasEdit.type === 'network') {
          data.entries = this.aliasEdit.entries.split('\n').map(l => l.trim()).filter(Boolean);
        }
        if (this.aliasEdit.type === 'port' || this.aliasEdit.type === 'domain') {
          data.entries = this.aliasEdit.entries.split('\n').map(l => l.trim()).filter(Boolean);
        }
        if (this.aliasEdit.type === 'group' || this.aliasEdit.type === 'port-group') {
          data.memberIds = this.aliasEdit.memberIds;
        }
        if (this.aliasEdit.type === 'client-group') {
          data.rateDown = this.aliasEdit.rateDown || 0;
          data.rateUp = this.aliasEdit.rateUp || 0;
        }
        const ipsetText = form.ipsetEntries.trim();
        const generation = form.type === 'ipset' && !ipsetText ? this._aliasGenerationOptions(form) : null;
        const regenerate = generation && ['country', 'asn', 'asnList'].some(key =>
          (generation[key] || '').trim() !== (form.generatorOpts?.[key] || '').trim());
        if (form.generatorOpts && !regenerate) data.autoRefresh = this._aliasRefreshConfig(form);
        await this.api.updateAlias(data);

        // For ipset: if user edited entries in textarea — upload new content
        if (form.type === 'ipset' && ipsetText) {
          try {
            const result = await this.api.uploadAliasFile({ id: this.aliasEdit.id, text: ipsetText });
            const count = result && result.entryCount ? result.entryCount : '?';
            this.showToast(`Alias updated — ${count} entries saved`, 'success');
          } catch (err) {
            this.showToast(`Alias saved, but entries upload failed: ${err.message}`, 'error');
          }
        } else if (regenerate) {
          if (!await this._startAliasGenerate(form.id, generation)) return;
        } else {
          this.showToast('Alias updated', 'success');
        }

        this.showAliasEdit = false;
        await this.loadAliases();
        if (this.aliasEdit.type === 'client-group') await this.loadClientGroups();
      } catch (err) {
        this.showToast(err.message || 'Failed to update alias', 'error');
      }
    },

async deleteAlias(alias) {
      const msg = alias.type === 'client-group'
        ? `Delete group "${alias.name}"? All peers will be moved to the default group.`
        : `Delete alias "${alias.name}"?`;
      if (!confirm(msg)) return;
      try {
        const res = await this.api.deleteAlias({ id: alias.id });
        await this.loadAliases();
        await this.loadClientGroups();
        if (alias.type === 'client-group') {
          const moved = res && res.movedCount ? res.movedCount : 0;
          const toast = moved > 0
            ? `Group "${alias.name}" deleted. ${moved} peer${moved > 1 ? 's' : ''} moved to default.`
            : `Group "${alias.name}" deleted.`;
          this.showToast(toast, 'success', 8000);
        } else {
          this.showToast('Alias deleted', 'success');
        }
      } catch (err) {
        this.showToast(err.message || 'Failed to delete alias', 'error');
      }
    },

async uploadAliasFile(aliasId, file) {
      try {
        const text = await file.text();
        const result = await this.api.uploadAliasFile({ id: aliasId, text });
        await this.loadAliases();
        const count = result && result.entryCount ? result.entryCount : '?';
        this.showToast(`Uploaded ${count} entries from ${file.name}`, 'success');
      } catch (err) {
        this.showToast(err.message || 'Failed to upload file', 'error');
      }
    },

_aliasRefreshConfig(form) {
      return { enabled: form.autoRefreshEnabled, days: form.autoRefreshDays };
    },

_hasAliasGenerationSource(form) {
      return Boolean(({ country: form.genCountry, asn: form.genAsn, 'asn-list': form.genAsnList }[form.genSource] || '').trim());
    },

_aliasGenerationOptions(form) {
      if (!this._hasAliasGenerationSource(form)) return null;
      return {
        source: form.genSource,
        country: form.genSource === 'country' ? form.genCountry : '',
        asn: form.genSource === 'asn' ? form.genAsn : '',
        asnList: form.genSource === 'asn-list' ? form.genAsnList : '',
        autoRefresh: this._aliasRefreshConfig(form),
      };
    },

async startAliasGenerate(form) {
      await this._startAliasGenerate(form.id, this._aliasGenerationOptions(form));
    },

async _startAliasGenerate(aliasId, opts) {
      try {
        const genOpts = {};
        const src = opts?.source || 'country';
        if (src === 'country' && opts?.country) genOpts.country = opts.country;
        else if (src === 'asn' && opts?.asn) genOpts.asn = opts.asn;
        else if (src === 'asn-list' && opts?.asnList) genOpts.asnList = opts.asnList;
        else {
          this.showToast('Please specify a generation source (country, ASN, or ASN list)', 'error');
          return false;
        }
        const { jobId } = await this.api.generateAlias({ id: aliasId, ...genOpts, autoRefresh: opts.autoRefresh });
        this.aliasGeneratingId = aliasId;
        this.aliasGenerateJobStatus = { status: 'running' };
        this.showToast('Generation started...', 'success');
        this._pollAliasJob(aliasId, jobId);
        return true;
      } catch (err) {
        this.showToast(err.message || 'Failed to start generation', 'error');
        return false;
      }
    },

_stopAliasJobPoll() {
      this._aliasPollGeneration = (this._aliasPollGeneration || 0) + 1;
      clearTimeout(this._aliasPollTimer);
      this._aliasPollTimer = null;
      this.aliasGeneratingId = null;
    },

_pollAliasJob(aliasId, jobId) {
      this._stopAliasJobPoll();
      this.aliasGeneratingId = aliasId;
      const generation = this._aliasPollGeneration;
      const poll = async () => {
        try {
          const status = await this.api.getAliasJobStatus({ id: aliasId, jobId });
          if (generation !== this._aliasPollGeneration) return;
          this.aliasGenerateJobStatus = status;
          if (status.status === 'running') {
            this._aliasPollTimer = setTimeout(poll, 3000);
            return;
          }
          this._stopAliasJobPoll();
          await this.loadAliases();
          if (status.status === 'done') {
            if (this.showAliasEdit && this.aliasEdit.id === aliasId) {
              const updated = this.aliases.find(alias => alias.id === aliasId);
              if (updated) {
                this.aliasEdit.generatorOpts = updated.generatorOpts;
                this.aliasEdit.entryCount = updated.entryCount;
                this.aliasEdit.ipsetEntries = '';
              }
            }
            this.showToast(`Generation done: ${status.entryCount} prefixes`, 'success');
          } else {
            this.showToast(`Generation failed: ${status.error || 'Job no longer available'}`, 'error');
          }
        } catch (err) {
          if (generation !== this._aliasPollGeneration) return;
          this._stopAliasJobPoll();
          console.error('_pollAliasJob error:', err);
        }
      };
      this._aliasPollTimer = setTimeout(poll, 3000);
    },

_aliasLabel(aliasId) {
      if (!aliasId || aliasId === 'any') return 'Any';
      const a = this.aliases.find(x => x.id === aliasId);
      return a ? a.name : aliasId;
    },

async openAliasFromBadge(aliasId) {
      if (!aliasId) return;
      this.activePage = 'firewall-aliases';
      if (!this.aliases.length) await this.loadAliases();
      const alias = this.aliases.find(a => a.id === aliasId);
      if (alias) await this.openAliasEdit(alias);
    },

async showAliasTooltip(event, aliasId) {
      const alias = this.aliases.find(a => a.id === aliasId);
      if (!alias) return;
      const rect = event.target.getBoundingClientRect();
      this.aliasTooltip = { id: aliasId, alias, x: rect.left, y: rect.bottom + 4, ipsetEntries: null, ipsetLoading: false };

      if (alias.type === 'ipset' || alias.type === 'client-group') {
        this.aliasTooltip.ipsetLoading = true;
        try {
          const res = await this.api.getAliasEntries({ id: aliasId });
          // Only update if still hovering the same alias
          if (this.aliasTooltip && this.aliasTooltip.id === aliasId) {
            this.aliasTooltip = Object.assign({}, this.aliasTooltip, {
              ipsetEntries: res.entries || [],
              ipsetLoading: false,
            });
          }
        } catch (e) {
          if (this.aliasTooltip && this.aliasTooltip.id === aliasId) {
            this.aliasTooltip = Object.assign({}, this.aliasTooltip, { ipsetLoading: false });
          }
        }
      }
    },

hideAliasTooltip() {
      this.aliasTooltip = null;
    },

    // ========================================================================
    // System Backup / Restore

async loadAliases() {
      const selection = this._serverSelectionGeneration;
      this.aliasesLoading = true;
      try {
        const res = await this.api.getAliases();
        if (selection !== this._serverSelectionGeneration) return;
        this.aliases = Array.isArray(res) ? res : (res.aliases || []);
      } catch (err) {
        if (selection !== this._serverSelectionGeneration) return;
        console.error('loadAliases error:', err);
        this.aliases = [];
      } finally {
        if (selection === this._serverSelectionGeneration) this.aliasesLoading = false;
      }
    },

    // ── Dashboard ──────────────────────────────────────────────────────────────
};
