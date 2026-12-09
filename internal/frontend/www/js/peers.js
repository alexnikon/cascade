/**
 * Peers feature methods for the Vue 2 application.
 * Methods intentionally operate on the Vue instance passed as this.
 */
export const peerMethods = {
openQuickPeerCreate() {
      this.peerCreateName = '';
      this.peerCreatePersistentKeepalive = '';
      this.peerCreateExpiredDate = '';
      this.peerCreateGroupId = this.defaultGroupId();
      this.peerCreateKeepaliveTimeout = this.globalSettings.defaultClientKeepaliveTimeout || '';
      this.showQuickPeerCreate = true;
    },

async createQuickPeer() {
      if (!this.activeInterfaceId) return;
      const name = this.peerCreateName;
      if (!name) return;

      const expiredAt = this.expiryDateTimeToUTC(this.peerCreateExpiredDate);
      if (this.peerCreateExpiredDate && !expiredAt) {
        this.showToast('Invalid expiry date and time', 'error');
        return;
      }
      const keepalive = this.peerCreatePersistentKeepalive.trim();
      const parsedKeepalive = keepalive ? this.parsePeerPersistentKeepalive(keepalive, this.peerSupportsKeepaliveRange()) : {};
      if (!parsedKeepalive) return;
      if (this.peerMutationInFlight) return;
      this.peerMutationInFlight = true;

      try {
        const payload = {
          name,
          ...parsedKeepalive,
          autoAllocateIP: true,
          generateKeys: true,
          expiredAt: expiredAt || undefined,
          groupId: this.peerCreateGroupId || this.defaultGroupId() || undefined,
        };
        if (this.currentInterface?.protocol === 'amneziawg-3.1') {
          payload.clientKeepaliveTimeout = this.peerCreateKeepaliveTimeout.trim();
        }

        await this.api.createTunnelInterfacePeer({
          interfaceId: this.activeInterfaceId,
          ...payload,
        });

        this.showQuickPeerCreate = false;
        this.peerCreateName = '';
        this.peerCreateExpiredDate = '';
        this.inlineGroupShowQuick = false;
        this.inlineGroupInput = '';

        await this.refreshPeers();
        await this.loadTunnelInterfaces();
        this.loadClientGroups();
        this.loadAliases();

        this.showToast('Client created!');
      } catch (err) {
        console.error('Failed to create peer:', err);
        this.showToast(`Failed: ${err.message}`, 'error');
      } finally {
        this.peerMutationInFlight = false;
      }
    },

    // ========================================================================
    // Peer management methods (admin-tunnel style)
    // ========================================================================

    // Returns the correct interfaceId for a peer action, works both in per-interface view and dashboard

_peerIfaceId(peer) {
      return (peer && peer.interfaceId) || this.activeInterfaceId;
    },

    // Extract IP from runtimeEndpoint "IP:port" string (IPv4 and IPv6)

peerPublicIP(endpoint) {
      if (!endpoint) return '';
      if (endpoint.startsWith('[')) {
        // IPv6: [::1]:51820 → ::1
        return endpoint.slice(1, endpoint.indexOf(']'));
      }
      // IPv4: 1.2.3.4:51820 → 1.2.3.4
      return endpoint.split(':')[0];
    },

    // Refresh peers: if an interface tab is selected, refresh that interface; otherwise refresh all (dashboard)

async _refreshPeersOrAll(opts = {}) {
      if (this.activeInterfaceId) {
        await this.refreshPeers(opts);
      } else {
        await this.refreshAllPeers(opts);
      }
    },

async resetPeerTraffic(peer) {
      if (this.peerTrafficResetInFlight || !['client', 'interconnect'].includes(peer.peerType)) return;
      const label = peer.peerType === 'interconnect' ? 'S2S peer' : 'client';
      if (!window.confirm(`Reset traffic counters for ${label} "${peer.name}"?`)) return;
      const remoteId = this.activeRemoteId;
      const interfaceId = this._peerIfaceId(peer);
      this.peerTrafficResetInFlight = true;
      try {
        await this.api.resetPeerTraffic({ interfaceId, peerId: peer.id });
        if (remoteId !== this.activeRemoteId) return;
        // Drain pending reads before fetching the committed reset state.
        await Promise.all([this.refreshPeersPromise, this.refreshAllPeersPromise]);
        if (remoteId !== this.activeRemoteId) return;
        this.$delete(this.peersPersist, peer.id);
        await this._refreshPeersOrAll();
        this.showToast(`${peer.peerType === 'interconnect' ? 'S2S peer' : 'Client'} traffic counters reset`);
      } catch (err) {
        this.showToast(err.message || err.toString(), 'error');
      } finally {
        this.peerTrafficResetInFlight = false;
      }
    },

async enablePeer(peer) {
      try {
        await this.api.enablePeer({ interfaceId: this._peerIfaceId(peer), peerId: peer.id });
        await this._refreshPeersOrAll();
      } catch (err) {
        this.showToast(err.message || err.toString(), 'error');
      }
    },

async disablePeer(peer) {
      try {
        await this.api.disablePeer({ interfaceId: this._peerIfaceId(peer), peerId: peer.id });
        await this._refreshPeersOrAll();
      } catch (err) {
        this.showToast(err.message || err.toString(), 'error');
      }
    },

async updatePeerAddress(peer, address) {
      try {
        await this.api.updatePeerAddress({ interfaceId: this._peerIfaceId(peer), peerId: peer.id, address });
        await this._refreshPeersOrAll();
      } catch (err) {
        this.showToast(err.message || err.toString(), 'error');
      }
    },


async confirmDeletePeer() {
      if (!this.peerDelete) return;
      const label = this.peerDelete.peerType === 'interconnect' ? 'Peer' : 'Client';
      try {
        await this.api.deleteTunnelInterfacePeer({
          interfaceId: this._peerIfaceId(this.peerDelete),
          peerId: this.peerDelete.id,
        });
        this.peerDelete = null;
        await this._refreshPeersOrAll();
        await this.loadTunnelInterfaces();
        if (label === 'Client') {
          this.loadClientGroups();
          this.loadAliases();
        }
        this.showToast(`${label} deleted!`);
      } catch (err) {
        this.showToast(err.message || err.toString(), 'error');
      }
    },

peerSupportsKeepaliveRange(peer) {
      const id = this._peerIfaceId(peer);
      const protocol = this.peerInterfaceProtocol(peer);
      if (!protocol && id) return Boolean(peer?.persistentKeepaliveV3);
      return protocol === 'amneziawg-3.1' ||
        (protocol === 'amneziawg-2.0' && this.globalSettings?.awgKeepaliveRangeSupported);
    },

peerInterfaceProtocol(peer) {
      const id = this._peerIfaceId(peer);
      return (this.tunnelInterfaces || []).find(item => item.id === id)?.protocol ||
        (id === this.activeInterfaceId ? this.currentInterface?.protocol : undefined);
    },

parsePeerPersistentKeepalive(value, supportsRange) {
      const match = /^(\d+)(?:-(\d+))?$/.exec(value);
      const min = Number(match?.[1]);
      const max = match?.[2] === undefined ? null : Number(match[2]);
      if (!match || min > 65535 || (max !== null && (!supportsRange || min < 1 || max < min || max > 65535))) {
        this.showToast(supportsRange
          ? 'Enter a Persistent Keepalive interval from 0 to 65535, or a range from 1 to 65535 (e.g. 5-25).'
          : 'Enter a whole number from 0 to 65535 for Persistent Keepalive.', 'error');
        return null;
      }
      return max === null ? { persistentKeepalive: min } : { persistentKeepaliveV3: `${min}-${max}` };
    },

openPeerEdit(peer) {
      const range = peer.persistentKeepaliveV3 || '';
      this.peerEditForm = {
        _peer: peer,
        name: peer.name || '',
        persistentKeepalive: range || String(peer.persistentKeepalive ?? 0),
        clientKeepaliveTimeout: peer.clientKeepaliveTimeout || '',
        endpoint: peer.endpoint || '',
        allowedIPs: peer.allowedIPs || '',
        clientAllowedIPs: peer.clientAllowedIPs || '',
        clientDNS: peer.clientDNS || '',
        rateDown: peer.rateDown ? peer.rateDown / 1000 : 0,
        rateUp:   peer.rateUp   ? peer.rateUp   / 1000 : 0,
        groupId: peer.groupId || (peer.peerType === 'client' ? this.defaultGroupId() : ''),
        expiredAt: this.expiryDateTimeForInput(peer.expiredAt),
      };
      this.showPeerEditModal = true;
    },

expiryDateTimeToUTC(value) {
      if (!value) return '';
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? '' : date.toISOString();
    },

expiryDateTimeForInput(value) {
      if (!value) return '';
      const date = value instanceof Date ? value : new Date(value);
      if (Number.isNaN(date.getTime())) return '';
      const pad = number => String(number).padStart(2, '0');
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    },

    // Return the client group name for a given groupId. Returns '' if not found.

peerGroupName(groupId) {
      if (!groupId) return '';
      const g = this.clientGroups.find(g => g.id === groupId);
      return g ? g.name : '';
    },

async savePeerEdit() {
      const peer = this.peerEditForm._peer;
      if (!peer) return;
      if (this.peerMutationInFlight) return;
      const isInterconnect = peer.peerType === 'interconnect';
      const supportsRange = this.peerSupportsKeepaliveRange(peer);
      const oldRange = peer.persistentKeepaliveV3 || '';
      const oldInterval = peer.persistentKeepalive ?? 0;
      const value = String(this.peerEditForm.persistentKeepalive).trim();
      const updates = { name: this.peerEditForm.name };
      if (value !== (oldRange || String(oldInterval))) {
        const parsed = this.parsePeerPersistentKeepalive(value, supportsRange);
        if (!parsed) return;
        if (parsed.persistentKeepaliveV3 !== undefined) {
          if (parsed.persistentKeepaliveV3 !== oldRange) updates.persistentKeepaliveV3 = parsed.persistentKeepaliveV3;
        } else {
          if (parsed.persistentKeepalive !== oldInterval || oldRange) updates.persistentKeepalive = parsed.persistentKeepalive;
          if (oldRange) updates.persistentKeepaliveV3 = '';
        }
      }
      if (this.peerInterfaceProtocol(peer) === 'amneziawg-3.1' && !isInterconnect) {
        const timeout = this.peerEditForm.clientKeepaliveTimeout.trim();
        if (timeout !== (peer.clientKeepaliveTimeout || '')) updates.clientKeepaliveTimeout = timeout;
      }
      if (isInterconnect) {
        updates.endpoint = this.peerEditForm.endpoint;
        updates.allowedIPs = this.peerEditForm.allowedIPs;
      } else {
        const expiredAt = this.expiryDateTimeToUTC(this.peerEditForm.expiredAt);
        if (this.peerEditForm.expiredAt && !expiredAt) {
          this.showToast('Invalid expiry date and time', 'error');
          return;
        }
        updates.clientAllowedIPs = this.peerEditForm.clientAllowedIPs;
        updates.clientDNS = this.peerEditForm.clientDNS;
        updates.rateDown = Math.round((Number(this.peerEditForm.rateDown) || 0) * 1000);
        updates.rateUp   = Math.round((Number(this.peerEditForm.rateUp)   || 0) * 1000);
        updates.groupId  = this.peerEditForm.groupId || '';
        updates.expiredAt = expiredAt;
      }
      this.peerMutationInFlight = true;
      try {
        await this.api.updateTunnelInterfacePeer({
          interfaceId: this._peerIfaceId(peer),
          peerId: peer.id,
          ...updates,
        });
        this.showPeerEditModal = false;
        this.peerEditForm._peer = null;
        await this._refreshPeersOrAll();
        if (!isInterconnect) {
          this.loadClientGroups();
          this.loadAliases();
        }
        this.showToast(isInterconnect ? 'Peer updated' : 'Client updated', 'success');
      } catch (err) {
        this.showToast(err.message || err.toString(), 'error');
      } finally {
        this.peerMutationInFlight = false;
      }
    },

    /**
     * Refresh peers with transfer stats (called periodically like admin tunnel's refresh()).
     */
};
