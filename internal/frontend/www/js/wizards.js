/**
 * Wizards feature methods for the application.
 * Methods intentionally operate on the Vue instance passed as this.
 */
export const wizardMethods = {
    // ── Wizard: Add Cascade Uplink ─────────────────────────────────

wizardUplinkInit() {
      const w = this.wizardUplink;
      w.step = 1;
      w.confText = '';
      w.confFileName = '';
      w.preview = null;
      w.ifaceName = '';
      w.selectedIfaceIds = [];
      w.createSrcAlias = true;
      w.srcAliasName = '';
      w.showInlineCreate = false;
      w.inlineIfaceName = '';
      w.inlineIfaceAddr = '';
      w.inlineIfacePort = '';
      w.inlineIfaceCreating = false;
      w.dstType = 'all';
      w.dstCountries = [];
      w.dstASN = '';
      w.dstNegate = false;
      w.dstAliasName = '';
      w.mssClamp = true;
      w.fallback = 'drop';
      w.gatewayName = '';
      w.fwRuleName = '';
      w.natRuleName = '';
      w.gatewayMonitorIP = '';
      w.applying = false;
      w.steps = [];
      w.createdIfaceId = '';
      w.createdSrcAliasId = '';
      w.createdDstAliasId = '';
      w.createdGatewayId = '';
      w.createdFwRuleId = '';
      w.createdNatRuleId = '';
      w.done = false;
      w.fatalError = '';
    },

wizardUplinkOnFileSelect(event) {
      const file = event.target.files[0];
      if (!file) return;
      this.wizardUplink.confFileName = file.name.replace(/\.conf$/i, '');
      if (!this.wizardUplink.ifaceName) {
        this.wizardUplink.ifaceName = this.wizardUplink.confFileName;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        this.wizardUplink.confText = e.target.result;
        this.wizardUplinkPreview();
      };
      reader.readAsText(file);
    },

async wizardUplinkPreview() {
      const w = this.wizardUplink;
      w.preview = null;
      if (!w.confText.trim()) return;
      try {
        const res = await this.api.parseTunnelConf({ conf: w.confText });
        w.preview = res;
        const base = (w.ifaceName || w.confFileName || 'uplink').trim();
        if (!w.srcAliasName) w.srcAliasName = 'src-' + base;
        if (!w.dstAliasName) w.dstAliasName = 'dst-' + base;
        if (!w.gatewayName) w.gatewayName = 'gw-' + base;
        if (!w.fwRuleName) w.fwRuleName = 'pbr-' + base;
        if (!w.natRuleName) w.natRuleName = 'nat-' + base;
        if (!w.gatewayMonitorIP) w.gatewayMonitorIP = res.peerMonitorIP || '';
      } catch (e) {
        // invalid conf — show nothing
      }
    },

wizardUplinkOnNameChange() {
      const w = this.wizardUplink;
      const base = (w.ifaceName || 'uplink').trim();
      w.srcAliasName = 'src-' + base;
      w.dstAliasName = 'dst-' + base;
      w.gatewayName  = 'gw-'  + base;
      w.fwRuleName   = 'pbr-' + base;
      w.natRuleName  = 'nat-' + base;
    },

wizardUplinkClientIfaces() {
      return this.tunnelInterfaces.filter(i => !i.disableRoutes);
    },

wizardUplinkIfaceSubnet(iface) {
      if (!iface.address) return '';
      const parts = iface.address.split('/');
      if (parts.length !== 2) return iface.address;
      const ip = parts[0].split('.');
      const prefix = parseInt(parts[1], 10);
      ip[3] = '0';
      return ip.join('.') + '/' + (prefix <= 24 ? prefix : 24);
    },

wizardUplinkToggleIface(id) {
      const idx = this.wizardUplink.selectedIfaceIds.indexOf(id);
      if (idx === -1) this.wizardUplink.selectedIfaceIds.push(id);
      else this.wizardUplink.selectedIfaceIds.splice(idx, 1);
    },

wizardUplinkSelectedSubnets() {
      return this.wizardUplink.selectedIfaceIds.map(id => {
        const iface = this.tunnelInterfaces.find(i => i.id === id);
        return iface ? this.wizardUplinkIfaceSubnet(iface) : '';
      }).filter(Boolean);
    },

async wizardUplinkInlineCreate() {
      const w = this.wizardUplink;
      w.inlineIfaceCreating = true;
      try {
        const body = { protocol: w.inlineIfaceProto };
        if (w.inlineIfaceName.trim()) body.name = w.inlineIfaceName.trim();
        if (w.inlineIfaceAddr.trim()) body.address = w.inlineIfaceAddr.trim();
        if (w.inlineIfacePort) body.listenPort = parseInt(w.inlineIfacePort, 10);
        const res = await this.api.createTunnelInterface(body);
        const newId = (res.interface || res).id;
        if (newId) {
          await this.api.startTunnelInterface({ interfaceId: newId }).catch(() => {});
        }
        await this.loadTunnelInterfaces();
        if (newId) w.selectedIfaceIds.push(newId);
        w.showInlineCreate = false;
        w.inlineIfaceName = '';
        w.inlineIfaceAddr = '';
        w.inlineIfacePort = '';
      } catch (e) {
        this.showToast(e.message || 'Failed to create interface', 'error');
      } finally {
        w.inlineIfaceCreating = false;
      }
    },

    // ── Apply ─────────────────────────────────────────────────────────────────

wizardUplinkStepAdd(label) {
      this.wizardUplink.steps.push({ label, status: 'pending', detail: '' });
      return this.wizardUplink.steps.length - 1;
    },

wizardUplinkStepSet(idx, status, detail) {
      this.wizardUplink.steps[idx] = {
        ...this.wizardUplink.steps[idx],
        status,
        detail: detail || '',
      };
    },

async wizardUplinkApply() {
      const w = this.wizardUplink;
      w.applying = true;
      w.steps = [];
      w.done = false;
      w.fatalError = '';
      const base = (w.ifaceName || 'uplink').trim();

      // Step 1: Create uplink interface
      const s0 = this.wizardUplinkStepAdd('Creating uplink interface');
      this.wizardUplinkStepSet(s0, 'running');
      let ifaceId = '';
      try {
        const res = await this.api.importTunnelConf({ name: w.ifaceName.trim(), conf: w.confText });
        ifaceId = res.interface.id;
        w.createdIfaceId = ifaceId;
        await this.loadTunnelInterfaces();
        this.wizardUplinkStepSet(s0, 'ok', ifaceId + (res.started ? '' : ' (not started)'));
      } catch (e) {
        this.wizardUplinkStepSet(s0, 'error', e.message);
        w.fatalError = e.message;
        w.applying = false;
        return;
      }

      // Step 2: Propagate MTU to client interfaces (if uplink conf specifies MTU)
      const uplinkMTU = w.preview && w.preview.mtu ? parseInt(w.preview.mtu, 10) : 0;
      if (uplinkMTU > 0 && w.selectedIfaceIds.length > 0) {
        const s1b = this.wizardUplinkStepAdd('Setting client interface MTU');
        this.wizardUplinkStepSet(s1b, 'running');
        try {
          await Promise.all(w.selectedIfaceIds.map(id =>
            this.api.updateTunnelInterface({ interfaceId: id, mtu: uplinkMTU })
          ));
          this.wizardUplinkStepSet(s1b, 'ok', uplinkMTU + ' bytes');
        } catch (e) {
          this.wizardUplinkStepSet(s1b, 'warn', e.message + ' — continuing');
        }
      }

      // Step 3: Ping check
      const s1 = this.wizardUplinkStepAdd('Checking reachability');
      this.wizardUplinkStepSet(s1, 'running');
      try {
        const host = w.preview && w.preview.peerEndpoint
          ? w.preview.peerEndpoint.split(':')[0] : '';
        if (host) {
          const pr = await this.api.ping({ host, count: 3 });
          if (pr.reachable) {
            this.wizardUplinkStepSet(s1, 'ok', host + ' — ' + pr.latencyMs + 'ms');
          } else {
            this.wizardUplinkStepSet(s1, 'warn', host + ' not reachable — continuing');
          }
        } else {
          this.wizardUplinkStepSet(s1, 'warn', 'No endpoint — skipped');
        }
      } catch (e) {
        this.wizardUplinkStepSet(s1, 'warn', 'Ping failed — continuing');
      }

      // Step 3: Source alias
      if (w.createSrcAlias && w.selectedIfaceIds.length > 0) {
        const s2 = this.wizardUplinkStepAdd('Creating source alias');
        this.wizardUplinkStepSet(s2, 'running');
        try {
          const subnets = this.wizardUplinkSelectedSubnets();
          const res = await this.api.createAlias({
            name: w.srcAliasName || ('src-' + base),
            type: 'network',
            entries: subnets,
          });
          w.createdSrcAliasId = (res.alias || res).id || '';
          this.wizardUplinkStepSet(s2, 'ok', subnets.join(', '));
        } catch (e) {
          this.wizardUplinkStepSet(s2, 'warn', e.message + ' — continuing');
        }
      }

      // Step 4: Destination alias (GEO / AS)
      if (w.dstType !== 'all') {
        const s3 = this.wizardUplinkStepAdd('Creating destination alias');
        this.wizardUplinkStepSet(s3, 'running');
        try {
          const res = await this.api.createAlias({
            name: w.dstAliasName || ('dst-' + base),
            type: 'ipset',
            entries: [],
          });
          const aliasId = (res.alias || res).id || '';
          w.createdDstAliasId = aliasId;
          const genBody = w.dstType === 'geo'
            ? { country: w.dstCountries.join(','), asn: '', asnList: '' }
            : { country: '', asn: w.dstASN.trim(), asnList: '' };
          const genRes = await this.api.generateAlias({ id: aliasId, ...genBody });
          const jobId = genRes.jobId;
          let finished = false;
          while (!finished) {
            await new Promise(r => setTimeout(r, 1000));
            const st = await this.api.getAliasJobStatus({ id: aliasId, jobId });
            this.wizardUplinkStepSet(s3, 'running', (st.progress || 0) + '% loaded…');
            if (st.status === 'done') { finished = true; }
            if (st.status === 'error') throw new Error(st.error || 'Generation failed');
          }
          this.wizardUplinkStepSet(s3, 'ok', w.dstAliasName + ' created');
        } catch (e) {
          this.wizardUplinkStepSet(s3, 'warn', e.message + ' — continuing');
        }
      }

      // Step 5: MSS clamping
      if (w.mssClamp && ifaceId) {
        const s4 = this.wizardUplinkStepAdd('Enabling MSS clamping');
        this.wizardUplinkStepSet(s4, 'running');
        try {
          await this.api.updateTunnelInterface({ interfaceId: ifaceId, mss: -1 });
          this.wizardUplinkStepSet(s4, 'ok', 'Auto PMTU');
        } catch (e) {
          this.wizardUplinkStepSet(s4, 'warn', e.message + ' — continuing');
        }
      }

      // Step 6: Gateway
      const s5 = this.wizardUplinkStepAdd('Creating gateway');
      this.wizardUplinkStepSet(s5, 'running');
      let gatewayId = '';
      try {
        const res = await this.api.createGateway({
          name: w.gatewayName || ('gw-' + base),
          interface: ifaceId,
          gatewayIP: w.gatewayMonitorIP,
          monitorAddress: w.gatewayMonitorIP,
          monitor: true,
          monitorInterval: 5,
          latencyThreshold: 500,
          monitorRule: 'icmp_only',
        });
        gatewayId = (res.gateway || res).id || '';
        w.createdGatewayId = gatewayId;
        this.wizardUplinkStepSet(s5, 'ok', w.gatewayName);
      } catch (e) {
        this.wizardUplinkStepSet(s5, 'warn', e.message + ' — continuing');
      }

      // Step 7: Firewall PBR rule
      const s6 = this.wizardUplinkStepAdd('Creating firewall PBR rule');
      this.wizardUplinkStepSet(s6, 'running');
      try {
        const srcPart = w.createdSrcAliasId
          ? { type: 'alias', aliasId: w.createdSrcAliasId }
          : { type: 'any' };
        const dstPart = w.dstType === 'all'
          ? { type: 'any' }
          : w.createdDstAliasId
            ? { type: 'alias', aliasId: w.createdDstAliasId, invert: w.dstNegate }
            : { type: 'any' };
        const res = await this.api.createFirewallRule({
          name: w.fwRuleName || ('pbr-' + base),
          interface: 'any',
          protocol: 'any',
          source: srcPart,
          destination: dstPart,
          action: 'accept',
          gatewayId: gatewayId || undefined,
          fallbackToDefault: w.fallback === 'allow',
        });
        w.createdFwRuleId = (res.rule || res).id || '';
        await this.api.applyFirewallRules();
        this.wizardUplinkStepSet(s6, 'ok', w.fwRuleName);
      } catch (e) {
        this.wizardUplinkStepSet(s6, 'warn', e.message + ' — continuing');
      }

      // Step 8: NAT MASQUERADE
      const s7 = this.wizardUplinkStepAdd('Creating NAT MASQUERADE rule');
      this.wizardUplinkStepSet(s7, 'running');
      try {
        const natBody = {
          name: w.natRuleName || ('nat-' + base),
          outInterface: ifaceId,
          type: 'MASQUERADE',
        };
        if (w.createdSrcAliasId) natBody.sourceAliasId = w.createdSrcAliasId;
        const res = await this.api.createNatRule(natBody);
        w.createdNatRuleId = (res.rule || res).id || '';
        this.wizardUplinkStepSet(s7, 'ok', w.natRuleName);
      } catch (e) {
        this.wizardUplinkStepSet(s7, 'warn', e.message);
      }

      w.applying = false;
      w.done = true;
    },

    // ══════════════════════════════════════════════════════════════════════════
    // Wizard: Cascade ↔ Cascade S2S
    // ══════════════════════════════════════════════════════════════════════════

async wizardS2SInit() {
      const w = this.wizardS2S;
      w.monitorMode = 'tunnel'; w.monitorIP = '1.1.1.1'; w.remoteEgress = ''; w.remoteEgressInterfaces = [];
      w.httpMonitor = false; w.httpMonitorURL = ''; w.httpExpectedStatus = 200; w.httpMonitorRule = 'any';
      w.step = 1;
      w.remoteId = ''; w.showAddRemote = false;
      w.addRemoteName = ''; w.addRemoteURL = ''; w.addRemoteMode = 'password';
      w.addRemoteUser = ''; w.addRemotePass = ''; w.addRemoteToken = '';
      w.addRemoteSkipTLS = false; w.addRemoteLoading = false;
      w.selectedIfaceIds = []; w.createSrcAlias = true; w.srcAliasName = '';
      w.dstType = 'all'; w.dstCountries = []; w.dstASN = ''; w.dstNegate = false; w.dstAliasName = '';
	  w.protocol = 'amneziawg-3.1'; w.mssClamp = true; w.fallback = 'drop';
      w.localIfaceName = ''; w.remoteIfaceName = ''; w.autoRemoteIfaceName = ''; w.gatewayName = ''; w.fwRuleName = '';
      w.applying = false; w.steps = []; w.repairPairs = []; w.repairKey = '';
      w.createdLocalIfaceId = '';
      w.createdSrcAliasId = ''; w.createdDstAliasId = '';
      w.createdGatewayId = ''; w.createdFwRuleId = '';
      w.done = false; w.fatalError = '';
      try {
        const res = await this.api.call({ method: 'get', path: '/remotes' });
        w.remotes = res.remotes || res || [];
      } catch (e) {
        w.remotes = [];
      }
    },

wizardS2SOnNameChange() {
      const w = this.wizardS2S;
      const base = (w.localIfaceName || 's2s').trim();
      if (!w.remoteIfaceName || w.remoteIfaceName === w.autoRemoteIfaceName) {
        w.remoteIfaceName = w.autoRemoteIfaceName = 'remote-' + base;
      }
      if (!w.srcAliasName || w.srcAliasName === 'src-' + base) w.srcAliasName = 'src-' + base;
      if (!w.dstAliasName || w.dstAliasName === 'dst-' + base) w.dstAliasName = 'dst-' + base;
      if (!w.gatewayName || w.gatewayName === 'gw-' + base) w.gatewayName = 'gw-' + base;
      if (!w.fwRuleName || w.fwRuleName === 'pbr-' + base) w.fwRuleName = 'pbr-' + base;
    },

async wizardS2SLoadEgress() {
      const w = this.wizardS2S;
      const rid = w.remoteId;
      try {
        const result = await this.api.remoteCall({ remoteId: rid, method: 'get', path: '/system/interfaces' });
        if (rid !== w.remoteId) return;
        w.remoteEgressInterfaces = this.wizardS2SEgressInterfaces(result);
        if (!w.remoteEgressInterfaces.some(i => i.name === w.remoteEgress)) {
          w.remoteEgress = w.remoteEgressInterfaces.length === 1 ? w.remoteEgressInterfaces[0].name : '';
        }
      } catch (e) { this.showToast('Cannot load remote interfaces: ' + e.message, 'error'); }
    },

wizardS2SEgressInterfaces(result) {
      return (result.interfaces || []).filter(i => i.name !== 'lo' && !/^(wg|awg|docker|veth|br-)/.test(i.name));
    },

wizardS2SAutoNames() {
      const w = this.wizardS2S;
      w.remoteEgress = ''; w.remoteEgressInterfaces = [];
      const remote = w.remotes.find(r => r.id === w.remoteId);
      const base = (remote ? remote.name.toLowerCase().replace(/[^a-z0-9]/g, '-') : 'cascade') + '-s2s';
      if (!w.localIfaceName) w.localIfaceName = base;
      if (!w.remoteIfaceName) w.remoteIfaceName = w.autoRemoteIfaceName = 'remote-' + base;
      if (!w.srcAliasName) w.srcAliasName = 'src-' + base;
      if (!w.dstAliasName) w.dstAliasName = 'dst-' + base;
      if (!w.gatewayName) w.gatewayName = 'gw-' + base;
      if (!w.fwRuleName) w.fwRuleName = 'pbr-' + base;
    },

async wizardS2SAddRemote() {
      const w = this.wizardS2S;
      w.addRemoteLoading = true;
      try {
        const body = {
          name: w.addRemoteName.trim(),
          url: w.addRemoteURL.trim(),
          skipTLS: w.addRemoteSkipTLS,
        };
        if (w.addRemoteMode === 'password') {
          body.username = w.addRemoteUser.trim();
          body.password = w.addRemotePass;
        } else {
          body.token = w.addRemoteToken.trim();
        }
        const res = await this.api.call({ method: 'post', path: '/remotes', body });
        const added = res.remote || res;
        w.remotes.push(added);
        w.remoteId = added.id;
        w.showAddRemote = false;
        w.addRemoteName = ''; w.addRemoteURL = ''; w.addRemoteUser = ''; w.addRemotePass = ''; w.addRemoteToken = '';
      } catch (e) {
        this.showToast(e.message || 'Failed to add remote', 'error');
      } finally {
        w.addRemoteLoading = false;
      }
    },

wizardS2SClientIfaces() {
      return (this.tunnelInterfaces || []).filter(i => !i.disableRoutes && this.wizardS2SIfaceSubnet(i));
    },

wizardS2SIfaceSubnet(iface) {
      const match = /^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/.exec(iface?.address || '');
      if (!match) return '';
      const octets = match[1].split('.').map(Number);
      const prefix = Number(match[2]);
      if (prefix < 1 || prefix > 32 || octets.some(octet => octet > 255)) return '';
      const network = octets.map((octet, index) => {
        const bits = Math.max(0, Math.min(8, prefix - index * 8));
        return octet & (0xff << (8 - bits));
      });
      return network.join('.') + '/' + prefix;
    },

wizardS2SToggleIface(id) {
      const idx = this.wizardS2S.selectedIfaceIds.indexOf(id);
      if (idx === -1) this.wizardS2S.selectedIfaceIds.push(id);
      else this.wizardS2S.selectedIfaceIds.splice(idx, 1);
    },

wizardS2SSelectedSubnets() {
      return this.wizardS2S.selectedIfaceIds.map(id => {
        const iface = this.wizardS2SClientIfaces().find(i => i.id === id);
        return iface ? this.wizardS2SIfaceSubnet(iface) : '';
      }).filter(Boolean);
    },

wizardS2SFreeSubnet(remoteAddresses) {
      const localUsed  = (this.tunnelInterfaces || []).map(i => i.address).filter(Boolean);
      const remoteUsed = remoteAddresses || [];
      const used = [...localUsed, ...remoteUsed];
      for (let base = 0; base < 256; base += 4) {
        const localIP  = `10.255.255.${base + 1}`;
        const remoteIP = `10.255.255.${base + 2}`;
        const inUse = used.some(addr =>
          addr.startsWith(localIP + '/') || addr.startsWith(localIP + ' ') || addr === localIP ||
          addr.startsWith(remoteIP + '/') || addr.startsWith(remoteIP + ' ') || addr === remoteIP
        );
        if (!inUse) return { localAddr: localIP + '/30', remoteAddr: remoteIP + '/30', localIP, remoteIP };
      }
      return null;
    },

wizardS2SStepAdd(label) {
      this.wizardS2S.steps.push({ label, status: 'pending', detail: '' });
      return this.wizardS2S.steps.length - 1;
    },

wizardS2SStepSet(idx, status, detail) {
      this.wizardS2S.steps[idx] = {
        ...this.wizardS2S.steps[idx],
        status,
        detail: detail || '',
      };
    },

async wizardS2SFindPairs(remote, localInterfaces) {
      const locals = localInterfaces.filter(i => i.disableRoutes && i.publicKey && i.address?.endsWith('/30'));
      if (!locals.length) return [];
      const { interfaces } = await remote('get', '/tunnel-interfaces');
      const peers = async (request, iface) => (await request('get', '/tunnel-interfaces/' + iface.id + '/peers')).peers;
      const localRequest = (method, path) => this.api.call({ method, path });
      const pairs = [];
      for (const local of locals) {
        const candidates = interfaces.filter(i => i.disableRoutes &&
          i.address !== local.address && this.wizardS2SIfaceSubnet(i) === this.wizardS2SIfaceSubnet(local));
        if (!candidates.length) continue;
        const localPeers = await peers(localRequest, local);
        for (const target of candidates) {
          if (!target.publicKey) continue;
          const remotePeers = await peers(remote, target);
          const findPeer = (list, iface) => list.find(p => p.peerType === 'interconnect' &&
            p.publicKey === iface.publicKey && p.address?.split('/')[0] === iface.address.split('/')[0]);
          const localPeer = findPeer(localPeers, target);
          const remotePeer = findPeer(remotePeers, local);
          // The wizard imports the remote peer first. That peer carries the PSK
          // needed to finish the local import after an interrupted setup.
          if (remotePeer && (localPeer || (!localPeers.length && remotePeers.length === 1))) {
            pairs.push({ key: local.id + ':' + target.id, local, target,
              missingLocalPeer: !localPeer, disabledPeer: !remotePeer.enabled || localPeer?.enabled === false });
          }
        }
      }
      return pairs;
    },

async wizardS2SEnsure(items, candidate, matches, create) {
      const existing = items.filter(candidate);
      if (existing.length === 0) return { object: await create(), status: 'Created' };
      if (existing.length !== 1 || !matches(existing[0])) {
        throw new Error('Existing configuration differs from the requested settings or is ambiguous. Kept unchanged.');
      }
      return { object: existing[0], status: 'Reused' };
    },

wizardS2SMatchesRoute(route, iface, nextHop) {
      return route.dev === iface && route.gateway === nextHop && route.enabled &&
        (!route.table || route.table === 'main' || route.table === '254') &&
        !route.gatewayId && !route.gatewayGroupId;
    },

async wizardS2SApply(repairKey = '', createNew = false) {
      const w = this.wizardS2S;
      if (w.applying) return;
      w.applying = true; w.steps = []; w.done = false; w.fatalError = '';
      w.createdSrcAliasId = ''; w.createdDstAliasId = ''; w.createdFwRuleId = '';
      w.repairPairs = []; w.repairKey = '';
      const sources = this.wizardS2SSelectedSubnets();
      if (!sources.length || sources.length !== w.selectedIfaceIds.length) {
        w.fatalError = 'Select at least one available client interface with an IPv4 subnet.';
        w.applying = false; return;
      }
      const rid = w.remoteId;
      if (w.monitorMode === 'internet') {
        const ip = (w.monitorIP || '').trim();
        const octets = ip.split('.').map(Number);
        if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip) || octets.some(n => n > 255)) {
          w.fatalError = 'Enter an IPv4 monitor address.';
          w.applying = false; return;
        }
        w.monitorIP = ip;
      }
      let requestedHTTP;
      if (w.httpMonitor) {
        try {
          const url = new URL(w.httpMonitorURL.trim());
          const expectedStatus = Number(w.httpExpectedStatus);
          if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
              !Number.isInteger(expectedStatus) || expectedStatus < 100 || expectedStatus > 599 ||
              !['any', 'all'].includes(w.httpMonitorRule)) {
            throw new Error('Invalid HTTP monitor settings');
          }
          requestedHTTP = { enabled: true, url: url.href, expectedStatus };
        } catch {
          w.fatalError = 'Enter a public HTTP or HTTPS URL and an expected status from 100 to 599.';
          w.applying = false; return;
        }
      }

      const remote = (method, path, body) => this.api.remoteCall({ remoteId: rid, method, path, body });
      const local = (path) => this.api.call({ method: 'get', path });
      let repair;
      let snapshot;
      try {
        const { interfaces } = await this.api.getTunnelInterfaces();
        const pairs = await this.wizardS2SFindPairs(remote, interfaces);
        if (pairs.length && !repairKey && !createNew) {
          w.repairPairs = pairs;
          w.repairKey = pairs.length === 1 ? pairs[0].key : '';
          w.applying = false;
          return;
        }
        if (repairKey) {
          repair = pairs.find(pair => pair.key === repairKey);
          if (!repair) throw new Error('The selected S2S pair could no longer be verified.');
          w.repairPairs = [];
          if (repair.local.protocol !== repair.target.protocol) {
            throw new Error('The two interfaces use different protocols. Kept unchanged.');
          }
          if (repair.local.protocol !== w.protocol) throw new Error('The existing pair uses ' + repair.local.protocol + '. Select that protocol in Options.');
          const [aliases, remoteAliases, gateways, routes, nat, rules, pending] = await Promise.all([
            local('/aliases'), remote('get', '/aliases'), local('/gateways'),
            remote('get', '/routing/routes'), remote('get', '/nat/rules'),
            local('/firewall/rules'), local('/firewall/pending'),
          ]);
          snapshot = { aliases: aliases || [], remoteAliases: remoteAliases || [], gateways: gateways.gateways, routes: routes.routes,
            nat: nat.rules, rules, pending: pending.hasPendingChanges };
          if (Object.values(snapshot).some(value => value == null)) throw new Error('Could not verify existing configuration.');
          for (const cidr of sources) {
            const routes = snapshot.routes.filter(route => route.destination === cidr);
            if (routes.length && (routes.length !== 1 || !this.wizardS2SMatchesRoute(routes[0], repair.target.id, repair.local.address.split('/')[0]))) {
              const actual = routes.map(route => (route.gateway || 'no next hop') + ' via ' + (route.dev || 'unspecified interface') +
                (route.enabled ? '' : ' (disabled)')).join(', ');
              throw new Error(cidr + ': existing return route ' + actual + ' differs from the selected tunnel. Kept unchanged.');
            }
          }
        } else if (interfaces.some(iface => iface.name === w.localIfaceName)) {
          throw new Error('An interface with the requested name exists, but its S2S pair could not be verified. Kept unchanged.');
        }
      } catch (e) {
        w.fatalError = e.message; w.applying = false; return;
      }

      const ensure = async (items, candidate, matches, create) => {
        if (!repair) return { object: await create(), status: 'Created' };
        return this.wizardS2SEnsure(items, candidate, matches, create);
      };
      const sameEntries = (entries) => Array.isArray(entries) &&
        new Set(entries).size === new Set(sources).size && sources.every(cidr => entries.includes(cidr));
      const named = (name) => item => item.name === name;
      const existingGateway = repair && snapshot.gateways.find(item =>
        item.interface === repair.local.id && item.gatewayIP === repair.target.address.split('/')[0]);
      const existingHTTP = existingGateway?.monitorRule !== 'icmp_only' && existingGateway?.monitorHttp?.url
        ? existingGateway.monitorHttp : null;
      const httpMonitor = existingHTTP || requestedHTTP;
      const needsMonitorNAT = w.monitorMode === 'internet' || Boolean(httpMonitor);
      let remoteEgress = w.remoteEgress;
      if (needsMonitorNAT) {
        try {
          const res = await remote('get', '/system/interfaces');
          const candidates = this.wizardS2SEgressInterfaces(res);
          if (!remoteEgress && repair) {
            const matches = new Set(snapshot.nat.filter(rule =>
              !rule.auto && rule.enabled && rule.type === 'MASQUERADE' &&
              (sameEntries([rule.source]) ||
                sameEntries(snapshot.remoteAliases.find(alias => alias.id === rule.sourceAliasId)?.entries)))
              .map(rule => rule.outInterface));
            if (matches.size === 1) remoteEgress = [...matches][0];
          }
          if (!candidates.some(i => i.name === remoteEgress)) {
            throw new Error('Select the remote internet interface in Options.');
          }
        } catch (e) {
          w.fatalError = e.message; w.applying = false; return;
        }
      }
      let subnet, localIfaceId, remoteIfaceId;
      if (repair) {
        localIfaceId = repair.local.id;
        remoteIfaceId = repair.target.id;
        subnet = { localIP: repair.local.address.split('/')[0], remoteIP: repair.target.address.split('/')[0] };
        w.createdLocalIfaceId = localIfaceId;
        const step = this.wizardS2SStepAdd('Checking existing S2S pair');
        if (!repair.local.enabled || !repair.target.enabled) {
          w.fatalError = 'The existing S2S pair has a disabled interface. Kept unchanged.';
          this.wizardS2SStepSet(step, 'error', w.fatalError);
          w.applying = false; return;
        }
        try {
          if (repair.disabledPeer) throw new Error('An interconnect peer is disabled. Kept unchanged.');
          if (repair.local.protocol.startsWith('amneziawg')) {
            const sharedFields = ['s1', 's2', 's3', 's4', 'h1', 'h2', 'h3', 'h4', 'headerProtectionKey'];
            const differences = sharedFields.filter(field => repair.local.settings?.[field] !== repair.target.settings?.[field]);
            if (differences.length) {
              throw new Error('AmneziaWG settings differ between the endpoints: ' + differences.join(', ') + '. Kept unchanged.');
            }
          }
          if (repair.missingLocalPeer) {
            const params = await remote('get', '/tunnel-interfaces/' + remoteIfaceId + '/export-params');
            if (params.publicKey !== repair.target.publicKey || !params.presharedKey) {
              throw new Error('The existing remote peer could not be verified for key exchange.');
            }
            await this.api.call({ method: 'post', path: '/tunnel-interfaces/' + localIfaceId + '/peers/import-json', body: params });
          }
          this.wizardS2SStepSet(step, 'ok', repair.missingLocalPeer ? 'Restored missing local peer' : 'Reused tunnel interfaces and peers');
        } catch (e) {
          this.wizardS2SStepSet(step, 'error', e.message);
          w.fatalError = e.message; w.applying = false; return;
        }
      } else {
        // Step 0: Pre-flight — verify source subnets are not already routed/NATed on remote.
        // Prevents partial execution when two servers share the same client subnets
        // (e.g. two Cascade nodes routing to the same exit via the same remote).
        {
          const sp = this.wizardS2SStepAdd('Checking source subnet availability on remote');
          this.wizardS2SStepSet(sp, 'running');

          this.wizardS2SStepSet(sp, 'running', `Local subnets: ${sources.join(', ')}`);

          // Fetch NAT rules and static routes from remote independently so we can report
          // which fetch failed; do NOT silently swallow errors as "no subnets".
          let natRules = null, remoteRoutes = null, fetchErr = '';
          try { natRules = (await this.api.remoteCall({ remoteId: rid, method: 'get', path: '/nat/rules' })).rules || []; }
          catch (e) { fetchErr += `NAT rules: ${e.message}; `; }
          try { remoteRoutes = (await this.api.remoteCall({ remoteId: rid, method: 'get', path: '/routing/routes' })).routes || []; }
          catch (e) { fetchErr += `Routes: ${e.message}; `; }

          if (natRules === null && remoteRoutes === null) {
            // Both fetches failed — cannot verify, block the wizard.
            const msg = `Cannot reach remote to verify subnet availability: ${fetchErr.trimEnd()}`;
            this.wizardS2SStepSet(sp, 'error', msg);
            w.fatalError = msg; w.applying = false; return;
          }

          // Collect all subnets already known on remote: NAT sources + static route destinations
          const remoteSubnets = [];
          for (const rule of (natRules || [])) {
            if (rule.source) remoteSubnets.push(rule.source);
          }
          for (const route of (remoteRoutes || [])) {
            if (route.destination) remoteSubnets.push(route.destination);
          }

          if (fetchErr) {
            // Partial fetch — note it but continue with what we have
            this.wizardS2SStepSet(sp, 'running', `Partial data (${fetchErr.trimEnd()}) — ${remoteSubnets.length} subnets found`);
          }

          const conflicts = sources.filter(s => remoteSubnets.includes(s));
          if (conflicts.length > 0) {
            const msg = `Source subnet(s) already present on remote: ${conflicts.join(', ')}. Another server may already route these subnets through this exit.`;
            this.wizardS2SStepSet(sp, 'error', msg);
            w.fatalError = msg; w.applying = false; return;
          }

          this.wizardS2SStepSet(sp, 'ok', `No conflicts — remote has ${remoteSubnets.length} existing subnet entries${fetchErr ? ' (partial data)' : ''}`);
        }

        // Step 1: Find free /30 — check both local and remote interfaces
        const s0 = this.wizardS2SStepAdd('Allocating S2S subnet');
        this.wizardS2SStepSet(s0, 'running');
        let remoteAddresses = [];
        try {
          const remoteIfaces = await this.api.remoteCall({ remoteId: rid, method: 'get', path: '/tunnel-interfaces' });
          remoteAddresses = ((remoteIfaces.interfaces || remoteIfaces || []).map(i => i.address)).filter(Boolean);
          this.wizardS2SStepSet(s0, 'running', `Local: ${(this.tunnelInterfaces||[]).length} ifaces, remote: ${remoteAddresses.length} ifaces`);
        } catch (e) {
          this.wizardS2SStepSet(s0, 'running', 'Could not fetch remote interfaces — checking local only');
        }
        subnet = this.wizardS2SFreeSubnet(remoteAddresses);
        if (!subnet) {
          this.wizardS2SStepSet(s0, 'error', '10.255.255.0/24 exhausted on local or remote');
          w.fatalError = 'No free /30 in 10.255.255.0/24'; w.applying = false; return;
        }
        this.wizardS2SStepSet(s0, 'ok', `${subnet.localAddr} ↔ ${subnet.remoteAddr}`);

        // Step 2: Create local S2S interface
        const s1 = this.wizardS2SStepAdd('Creating local S2S interface');
        this.wizardS2SStepSet(s1, 'running');
        let localSettings = null;
        try {
          const body = { name: w.localIfaceName, address: subnet.localAddr, disableRoutes: true, protocol: w.protocol };
          const res = await this.api.createTunnelInterface(body);
          const iface = res.interface || res;
          localIfaceId = iface.id || '';
          localSettings = iface.settings || null;
          w.createdLocalIfaceId = localIfaceId;
          await this.api.startTunnelInterface({ interfaceId: localIfaceId });
          await this.loadTunnelInterfaces();
          this.wizardS2SStepSet(s1, 'ok', w.localIfaceName);
        } catch (e) {
          this.wizardS2SStepSet(s1, 'error', e.message);
          w.fatalError = e.message; w.applying = false; return;
        }

        // Step 3: Create remote S2S interface
        const s2 = this.wizardS2SStepAdd('Creating remote S2S interface');
        this.wizardS2SStepSet(s2, 'running');
        try {
          const name = w.remoteIfaceName === w.autoRemoteIfaceName
            ? w.remoteIfaceName + '-' + subnet.remoteIP.split('.').pop()
            : w.remoteIfaceName;
          const body = { name, address: subnet.remoteAddr, disableRoutes: true, protocol: w.protocol };
          // Copy the exact shared settings, including the AWG 3.1 header key.
          if (w.protocol.startsWith('amneziawg-') && localSettings) body.settings = localSettings;
          const res = await this.api.remoteCall({ remoteId: rid, method: 'post', path: '/tunnel-interfaces', body });
          const remoteIface = res.interface || res;
          remoteIfaceId = remoteIface.id || '';
          await this.api.remoteCall({ remoteId: rid, method: 'post', path: `/tunnel-interfaces/${remoteIfaceId}/start`, body: {} });
          this.wizardS2SStepSet(s2, 'ok', name);
        } catch (e) {
          this.wizardS2SStepSet(s2, 'error', e.message);
          w.fatalError = e.message; w.applying = false; return;
        }

        // Step 4: Exchange WireGuard params
        // Order matters for PSK sync:
        //   1. Export local (no PSK yet)  → import into remote  → remote generates PSK
        //   2. Export remote (PSK present) → import into local   → local receives same PSK
        // Reversing the export order causes both sides to generate independent PSKs → handshake failure.
        const s3 = this.wizardS2SStepAdd('Exchanging WireGuard keys');
        this.wizardS2SStepSet(s3, 'running');
        try {
          // export-params for disableRoutes=true already returns allowedIPs=0.0.0.0/0 — keep as-is.
          const localParams = await this.api.call({ method: 'get', path: `/tunnel-interfaces/${localIfaceId}/export-params` });
          await this.api.remoteCall({ remoteId: rid, method: 'post', path: `/tunnel-interfaces/${remoteIfaceId}/peers/import-json`, body: localParams });
          // Remote now has an interconnect peer with a generated PSK — re-export to get it.
          const remoteParams = await this.api.remoteCall({ remoteId: rid, method: 'get', path: `/tunnel-interfaces/${remoteIfaceId}/export-params` });
          await this.api.call({ method: 'post', path: `/tunnel-interfaces/${localIfaceId}/peers/import-json`, body: remoteParams });
          this.wizardS2SStepSet(s3, 'ok', 'Keys exchanged');
        } catch (e) {
          this.wizardS2SStepSet(s3, 'error', e.message);
          w.fatalError = e.message; w.applying = false; return;
        }

      }

      // Source alias
      if (w.createSrcAlias) {
        const s4 = this.wizardS2SStepAdd('Creating source alias');
        this.wizardS2SStepSet(s4, 'running');
        try {
          const subnets = sources;
          const { object, status } = await ensure(snapshot?.aliases, named(w.srcAliasName),
            alias => alias.type === 'network' && sameEntries(alias.entries),
            async () => { const res = await this.api.createAlias({ name: w.srcAliasName, type: 'network', entries: subnets }); return res.alias || res; });
          w.createdSrcAliasId = object.id || '';
          if (!w.createdSrcAliasId) throw new Error('Source alias was not created');
          this.wizardS2SStepSet(s4, 'ok', status + ': ' + subnets.join(', '));
        } catch (e) {
          this.wizardS2SStepSet(s4, 'warn', e.message + ' — continuing');
        }
      }

      // Destination alias (GEO/AS)
      if (w.dstType !== 'all') {
        const s5 = this.wizardS2SStepAdd('Creating destination alias');
        this.wizardS2SStepSet(s5, 'running');
        try {
          const countries = w.dstType === 'geo' ? w.dstCountries.map(code => code.toUpperCase()).sort().join(',') : '';
          const asn = w.dstType === 'as' ? w.dstASN.trim() : '';
          const existing = snapshot?.aliases.filter(named(w.dstAliasName)) || [];
          if (existing.length) {
            const { object } = await this.wizardS2SEnsure(existing, () => true, alias => {
              const opts = alias.generatorOpts || {};
              return alias.type === 'ipset' && alias.entryCount > 0 &&
                (opts.country || '').toUpperCase().split(',').sort().join(',') === countries &&
                (opts.asn || '') === asn && !opts.asnList;
            });
            w.createdDstAliasId = object.id;
            this.wizardS2SStepSet(s5, 'ok', 'Reused: ' + w.dstAliasName);
          } else {
            const res = await this.api.createAlias({ name: w.dstAliasName, type: 'ipset', entries: [] });
            const aliasId = (res.alias || res).id || '';
            if (!aliasId) throw new Error('Destination alias was not created');
            const genBody = w.dstType === 'geo'
              ? { country: w.dstCountries.join(','), asn: '', asnList: '' }
              : { country: '', asn: w.dstASN.trim(), asnList: '' };
            const genRes = await this.api.generateAlias({ id: aliasId, ...genBody });
            const jobId = genRes.jobId;
            let finished = false;
            while (!finished) {
              await new Promise(r => setTimeout(r, 1000));
              const st = await this.api.getAliasJobStatus({ id: aliasId, jobId });
              this.wizardS2SStepSet(s5, 'running', (st.progress || 0) + '% loaded…');
              if (st.status === 'done') {
                if (!(st.entryCount > 0)) throw new Error('Destination alias has no entries');
                finished = true;
              }
              if (st.status === 'error' || st.status === 'unknown') throw new Error(st.error || 'Generation failed');
            }
            w.createdDstAliasId = aliasId;
            this.wizardS2SStepSet(s5, 'ok', w.dstAliasName + ' created');
          }
        } catch (e) {
          this.wizardS2SStepSet(s5, 'warn', e.message + ' — continuing');
        }
      }

      // Step 7: MSS clamping on local S2S interface
      if (repair && repair.local.mss !== (w.mssClamp ? -1 : 0)) {
        const step = this.wizardS2SStepAdd('Checking MSS clamping');
        this.wizardS2SStepSet(step, 'warn', 'Current MSS: ' + repair.local.mss + ', requested: ' + (w.mssClamp ? -1 : 0) + '. Kept unchanged.');
      }
      if (!repair && w.mssClamp && localIfaceId) {
        const s6 = this.wizardS2SStepAdd('Enabling MSS clamping');
        this.wizardS2SStepSet(s6, 'running');
        try {
          await this.api.updateTunnelInterface({ interfaceId: localIfaceId, mss: -1 });
          this.wizardS2SStepSet(s6, 'ok', 'Auto PMTU');
        } catch (e) {
          this.wizardS2SStepSet(s6, 'warn', e.message + ' — continuing');
        }
      }

      // Remote return routes (client subnets → local S2S IP)
      const s9 = this.wizardS2SStepAdd('Adding return routes on remote');
      this.wizardS2SStepSet(s9, 'running');
      try {
        const results = [];
        for (const cidr of new Set(sources)) {
          const body = { destination: cidr, gateway: subnet.localIP, dev: remoteIfaceId, enabled: true };
          try {
            const { status } = await ensure(snapshot?.routes, route => route.destination === cidr,
              route => this.wizardS2SMatchesRoute(route, body.dev, body.gateway),
              () => remote('post', '/routing/routes', body));
            results.push(status + ': ' + cidr);
          } catch (e) { throw new Error(cidr + ': ' + e.message); }
        }
        this.wizardS2SStepSet(s9, 'ok', results.join(', '));
      } catch (e) {
        this.wizardS2SStepSet(s9, 'error', e.message);
      }

      if (repair && w.steps[s9].status === 'error') {
        w.fatalError = w.steps[s9].detail;
        w.applying = false; return;
      }

      // Remote NAT MASQUERADE on system interface
      const s10 = this.wizardS2SStepAdd('Adding NAT on remote');
      this.wizardS2SStepSet(s10, 'running');
      try {
        const ifacesRes = await this.api.remoteCall({ remoteId: rid, method: 'get', path: '/system/interfaces' });
        const ifaces = ifacesRes.interfaces || [];
        const sysIface = needsMonitorNAT
          ? ifaces.find(i => i.name === remoteEgress)
          : ifaces.find(i => !i.name.startsWith('wg') && !i.name.startsWith('awg') && i.name !== 'lo');
        if (!sysIface) throw new Error('No system interface found on remote');
        const natBody = { name: 'nat-s2s-' + remoteIfaceId, outInterface: sysIface.name, type: 'MASQUERADE' };
        if (repair) {
          const candidates = snapshot.nat.filter(rule => rule.name === natBody.name ||
            sources.includes(rule.source) ||
            snapshot.remoteAliases.find(alias => alias.id === rule.sourceAliasId)?.entries?.some(cidr => sources.includes(cidr)));
          if (candidates.length) {
            const { status } = await this.wizardS2SEnsure(candidates, () => true, rule =>
              !rule.auto && rule.enabled && rule.type === natBody.type && rule.outInterface === natBody.outInterface &&
              (sameEntries(snapshot.remoteAliases.find(alias => alias.id === rule.sourceAliasId)?.entries) ||
                (!rule.sourceAliasId && sameEntries([rule.source]))));
            this.wizardS2SStepSet(s10, 'ok', status + ': ' + sysIface.name);
          }
        }
        if (w.steps[s10].status !== 'ok') {
          const name = 'src-s2s-' + remoteIfaceId + '-remote';
          const matchesAlias = alias => alias.type === 'network' && sameEntries(alias.entries);
          const legacyName = w.srcAliasName + '-remote';
          const aliases = snapshot?.remoteAliases;
          const candidate = aliases?.some(named(name))
            ? named(name)
            : alias => alias.name === legacyName && matchesAlias(alias);
          const { object: alias } = await ensure(aliases, candidate, matchesAlias,
            async () => { const res = await remote('post', '/aliases', { name, type: 'network', entries: sources }); return res.alias || res; });
          if (!alias.id) throw new Error('Remote source alias was not created');
          natBody.sourceAliasId = alias.id;
          await remote('post', '/nat/rules', natBody);
          this.wizardS2SStepSet(s10, 'ok', 'Created: ' + sysIface.name);
        }
      } catch (e) {
        this.wizardS2SStepSet(s10, 'error', e.message);
      }

      let monitorNATReady = false;
      if (needsMonitorNAT && !w.steps.some(step => step.status === 'error')) {
        const monitorStep = this.wizardS2SStepAdd('Preparing internet monitor NAT');
        this.wizardS2SStepSet(monitorStep, 'running');
        try {
          const body = { name: 'monitor-s2s-' + remoteIfaceId, source: subnet.localIP + '/32',
            outInterface: remoteEgress, type: 'MASQUERADE' };
          const rules = snapshot?.nat || (await remote('get', '/nat/rules')).rules || [];
          const { status } = await this.wizardS2SEnsure(rules, rule => rule.name === body.name || rule.source === body.source,
            rule => !rule.auto && rule.enabled && rule.source === body.source && !rule.sourceAliasId &&
              rule.type === body.type && rule.outInterface === body.outInterface,
            () => remote('post', '/nat/rules', body));
          monitorNATReady = true;
          this.wizardS2SStepSet(monitorStep, 'ok', status + ': ' + body.source + ' via ' + remoteEgress);
        } catch (e) { this.wizardS2SStepSet(monitorStep, 'error', e.message); }
      }

      // Keep existing monitor settings when repairing an HTTP-enabled gateway.
      const s7 = this.wizardS2SStepAdd('Creating gateway');
      this.wizardS2SStepSet(s7, 'running');
      let gatewayId = '';
      try {
        if (httpMonitor && !monitorNATReady) throw new Error('Remote monitor NAT is not ready');
        const body = {
          name: w.gatewayName,
          interface: localIfaceId,
          gatewayIP: subnet.remoteIP,
          monitorAddress: w.monitorMode === 'internet' ? w.monitorIP : subnet.remoteIP,
          monitor: true,
          monitorInterval: 5,
          latencyThreshold: 500,
          monitorRule: httpMonitor ? (existingHTTP ? existingGateway.monitorRule : w.httpMonitorRule) : 'icmp_only',
          ...(httpMonitor ? { monitorHttp: httpMonitor } : {}),
        };
        const { object, status } = await ensure(snapshot?.gateways,
          item => item.name === body.name || (item.interface === body.interface && item.gatewayIP === body.gatewayIP),
          item => item.interface === body.interface && item.gatewayIP === body.gatewayIP &&
            item.monitor && item.enabled && !item.adminDown &&
            (existingHTTP ? item.id === existingGateway.id : (item.monitorAddress || item.gatewayIP) === body.monitorAddress &&
              item.monitorInterval === body.monitorInterval && item.monitorRule === body.monitorRule &&
              item.latencyThreshold === body.latencyThreshold),
          async () => { const res = await this.api.createGateway(body); return res.gateway || res; });
        gatewayId = object.id || '';
        if (!gatewayId) throw new Error('Gateway was not created');
        w.createdGatewayId = gatewayId;
        this.wizardS2SStepSet(s7, 'ok', status + ': ' + object.name + (existingHTTP ? ' (existing HTTP settings)' : ''));
      } catch (e) {
        this.wizardS2SStepSet(s7, 'warn', e.message + ' — continuing');
      }

      if (w.monitorMode === 'internet' && monitorNATReady) {
        const probeStep = this.wizardS2SStepAdd('Checking ICMP through S2S');
        this.wizardS2SStepSet(probeStep, 'running', w.monitorIP);
        try {
          const result = await this.api.call({ method: 'post', path: '/diagnostics/ping', body: { host: w.monitorIP, interface: localIfaceId, count: 3 } });
          if (!result.reachable) throw new Error('Monitor IP did not reply through the tunnel. Check peer connectivity, remote forwarding, egress NAT and ICMP filtering.');
          this.wizardS2SStepSet(probeStep, 'ok', w.monitorIP + ' replied through ' + localIfaceId);
        } catch (e) { this.wizardS2SStepSet(probeStep, 'error', e.message); }
      }
      if (httpMonitor && gatewayId && monitorNATReady) {
        const step = this.wizardS2SStepAdd('Checking HTTP through S2S');
        this.wizardS2SStepSet(step, 'running');
        try {
          const probe = await this.api.call({ method: 'post', path: '/gateways/' + encodeURIComponent(gatewayId) + '/http-probe' });
          if (!probe.statusCode || probe.statusCode !== probe.expectedStatus) {
            throw new Error('HTTP ' + probe.statusCode + ', expected ' + probe.expectedStatus);
          }
          this.wizardS2SStepSet(step, 'ok', 'HTTP ' + probe.statusCode + ' in ' + probe.latencyMs + ' ms');
        } catch (e) { this.wizardS2SStepSet(step, 'error', e.message); }
      }
      // Apply PBR after the remote return path and NAT are ready.
      const pbrStep = this.wizardS2SStepAdd('Creating firewall PBR rules');
      const prerequisitesReady = gatewayId
        && (!w.createSrcAlias || w.createdSrcAliasId)
        && (w.dstType === 'all' || w.createdDstAliasId)
        && !w.steps.some(step => step.status === 'error');
      if (!prerequisitesReady) {
        this.wizardS2SStepSet(pbrStep, 'error', 'Skipped because routing prerequisites failed');
      } else {
        this.wizardS2SStepSet(pbrStep, 'running');
        try {
          const sourceEndpoints = w.createdSrcAliasId
            ? [{ type: 'alias', aliasId: w.createdSrcAliasId }]
            : [...new Set(sources)].map(value => ({ type: 'cidr', value }));
          const destination = w.dstType === 'all' ? { type: 'any' }
            : { type: 'alias', aliasId: w.createdDstAliasId, invert: w.dstNegate };
          const sameEndpoint = (actual, expected) => actual?.type === expected.type &&
            (actual.value || '') === (expected.value || '') && (actual.aliasId || '') === (expected.aliasId || '') &&
            Boolean(actual.invert) === Boolean(expected.invert) && !actual.port && !actual.portAliasId;
          const results = [];
          for (const source of sourceEndpoints) {
            const name = sourceEndpoints.length === 1 ? w.fwRuleName : w.fwRuleName + ' (' + source.value + ')';
            const sameTraffic = rule => rule.interface === 'any' && rule.protocol === 'any' &&
              sameEndpoint(rule.source, source) && sameEndpoint(rule.destination, destination);
            const candidate = rule => rule.name === name || sameTraffic(rule);
            const previous = snapshot?.rules.find(candidate);
            if (previous && previous.gatewayId !== gatewayId) {
              const actual = snapshot.gateways.find(gateway => gateway.id === previous.gatewayId)?.name || 'another gateway or gateway group';
              throw new Error(previous.name + ' uses ' + actual + ', expected ' + w.gatewayName + '. Kept unchanged.');
            }
            const { object, status } = await ensure(snapshot?.rules, candidate,
              rule => rule.enabled && sameTraffic(rule) && rule.action === 'accept' && rule.gatewayId === gatewayId &&
                !rule.gatewayGroupId && !rule.applyToLocal && rule.fallbackToDefault === (w.fallback === 'allow'),
              async () => {
                const res = await this.api.createFirewallRule({
                  name, interface: 'any', protocol: 'any', source, destination,
                  action: 'accept', gatewayId, fallbackToDefault: w.fallback === 'allow',
                });
                return res.rule || res;
              });
            if (!object.id) throw new Error('Firewall rule was not created');
            w.createdFwRuleId = object.id;
            results.push(status);
          }
          if (!repair) await this.api.applyFirewallRules();
          // Applying promotes the entire firewall draft, including unrelated edits.
          const needsApply = repair && (snapshot.pending || results.includes('Created'));
          this.wizardS2SStepSet(pbrStep, needsApply ? 'warn' : 'ok', needsApply
            ? results.join(', ') + '. Review and apply pending changes in Firewall → Rules.'
            : results.join(', ') + ': ' + w.fwRuleName);
        } catch (e) {
          this.wizardS2SStepSet(pbrStep, 'error', e.message);
        }
      }

      w.applying = false;
      const incomplete = w.steps.filter(step => step.status !== 'ok');
      w.done = incomplete.length === 0;
      if (!w.done) {
        w.fatalError = 'Setup incomplete. Created objects remain in place. Review these steps before retrying: ' + incomplete.map(step => step.label + ': ' + step.detail).join('; ');
      }
    },

};
