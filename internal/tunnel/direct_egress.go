package tunnel

import (
	"errors"
	"fmt"
	"net/netip"
	"strings"

	"github.com/alexnikon/cascade/internal/db"
	"github.com/alexnikon/cascade/internal/nat"
)

func (t *TunnelInterface) directEgressConfig() nat.DirectEgressConfig {
	return nat.DirectEgressConfig{
		ID: t.ID, Address: t.Address, IPv4: t.DirectEgressIPv4, Strict: t.StrictEgress,
	}
}

func (t *TunnelInterface) DirectEgress() (nat.DirectEgressConfig, nat.DirectEgressStatus) {
	t.statusMu.Lock()
	defer t.statusMu.Unlock()
	return t.directEgressConfig(), nat.DirectEgressState(t.ID)
}

func (t *TunnelInterface) updateDirectEgress(upd InterfaceUpdate) error {
	t.statusMu.Lock()
	defer t.statusMu.Unlock()
	old := t.directEgressConfig()
	next := old
	if upd.DirectEgressIPv4 != nil {
		next.IPv4 = strings.TrimSpace(*upd.DirectEgressIPv4)
	}
	if upd.StrictEgress != nil {
		next.Strict = *upd.StrictEgress
	}
	disableRoutes := t.DisableRoutes
	if upd.DisableRoutes != nil {
		disableRoutes = *upd.DisableRoutes
	}
	if next.IPv4 != "" && (disableRoutes || t.Uplink) {
		return fmt.Errorf("Direct Egress IPv4 requires a client interface with routing enabled")
	}
	proposed := next
	if upd.Address != nil {
		proposed.Address = strings.TrimSpace(*upd.Address)
	}
	if err := nat.ValidateDirectEgress(proposed, false); err != nil {
		return err
	}
	if (proposed.Address != old.Address || proposed.IPv4 != old.IPv4) && !disableRoutes && !t.Uplink {
		if err := validateDirectEgressSubnet(t.ID, proposed.Address, proposed.IPv4 != ""); err != nil {
			return err
		}
	}
	if next == old {
		// An explicit repeat of the egress fields is also an operator retry.
		if t.Enabled && (upd.DirectEgressIPv4 != nil || upd.StrictEgress != nil) &&
			nat.DirectEgressState(t.ID).State == "error" {
			if err := nat.SetDirectEgress(next, true); err != nil {
				return err
			}
			if status := nat.DirectEgressState(t.ID); status.State == "error" {
				return errors.New(status.Error)
			}
		}
		return nil
	}
	if err := nat.ValidateDirectEgress(next, next.IPv4 != old.IPv4 || next.Strict != old.Strict); err != nil {
		return err
	}
	// While a subnet change is pending, keep the old guard on the
	// running tunnel. The normal restart applies the new subnet.
	if t.Enabled {
		err := nat.SetDirectEgress(next, true)
		if err == nil && next.IPv4 != "" {
			if status := nat.DirectEgressState(t.ID); status.State == "error" {
				err = errors.New(status.Error)
			}
		}
		if err != nil {
			rollbackErr := nat.SetDirectEgress(old, true)
			if rollbackErr == nil && old.IPv4 == "" {
				nat.RecordDirectEgressRejection(t.ID, err)
			}
			return errors.Join(err, rollbackErr)
		}
	}
	if _, err := db.DB().Exec("UPDATE interfaces SET direct_egress_ipv4=?, strict_egress=? WHERE id=?",
		next.IPv4, boolInt(next.Strict), t.ID); err != nil {
		if t.Enabled {
			return errors.Join(err, nat.SetDirectEgress(old, true))
		}
		return err
	}
	t.DirectEgressIPv4, t.StrictEgress = next.IPv4, next.Strict
	return nil
}

// POSTROUTING observes the original client address after forwarding, so
// two routed client interfaces cannot share a subnet used by Direct Egress.
func validateDirectEgressSubnet(id, address string, configured bool) error {
	prefix, err := netip.ParsePrefix(address)
	if err != nil || !prefix.Addr().Is4() {
		return nil
	}
	rows, err := db.DB().Query(`SELECT id, address FROM interfaces
  WHERE id!=? AND disable_routes=0 AND uplink=0 AND (? OR direct_egress_ipv4!='')`, id, configured)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var otherID, otherAddress string
		if err := rows.Scan(&otherID, &otherAddress); err != nil {
			return err
		}
		other, err := netip.ParsePrefix(otherAddress)
		if err == nil && prefix.Overlaps(other) {
			return fmt.Errorf("Direct Egress IPv4 requires non-overlapping client subnets; %s overlaps %s", prefix.Masked(), otherID)
		}
	}
	return rows.Err()
}
