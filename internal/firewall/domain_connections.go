package firewall

import (
	"crypto/sha256"
	"encoding/binary"
	"fmt"
	"time"
)

// domainConnectionMark identifies a rule independently of its reusable routing
// mark. A changed rule or domain list stops restoring the old connection mark.
// Only positive domain matches use this path: a DNS TTL must not reclassify
// packets of an already matched connection.
func (m *Manager) domainConnectionMark(rule *Rule, f fam, srcParts []string, combos []portCombo) uint32 {
	dst := rule.Destination
	if !isPBRRule(rule) || dst.Type != "alias" || dst.Invert {
		return 0
	}
	alias, err := m.am.GetByID(dst.AliasID)
	if err != nil || alias == nil || alias.Type != "domain" {
		return 0
	}

	fingerprint := sha256.New()
	fmt.Fprintf(fingerprint, "%s|%t|%d|%q|%q|%q|%t|%#v|%q|%q|%#v",
		rule.ID, f.v6, *rule.Fwmark, rule.GatewayID, rule.GatewayGroupID,
		rule.Interface, rule.FallbackToDefault, rule.Source, srcParts, alias.Entries, combos)
	return binary.BigEndian.Uint32(fingerprint.Sum(nil)) | 0x80000000
}

// Restore only forwarded packets in the original direction. Marking replies
// would route them back to the egress gateway instead of to the client.
func restoreDomainConnectionMark(rule *Rule, f fam, srcParts []string, mark uint32) error {
	if mark == 0 {
		return nil
	}
	for _, srcPart := range srcParts {
		flags := buildAddrFlags(rule, srcPart, "")
		match := fmt.Sprintf("%s -t mangle -A FIREWALL_MANGLE%s -m conntrack --ctdir ORIGINAL -m connmark --mark 0x%x",
			f.ipt, flags, mark)
		if _, err := fwExec(fmt.Sprintf("%s -j MARK --set-mark %d", match, *rule.Fwmark), 10*time.Second, true); err != nil {
			return err
		}
		if _, err := fwExec(match+" -j RETURN", 10*time.Second, true); err != nil {
			return err
		}
	}
	return nil
}

// Save the classification only after this rule's normal destination and port
// matches select it. Leave connection marks owned by other policies intact.
func saveDomainConnectionMark(rule *Rule, f fam, mark uint32) error {
	if mark == 0 {
		return nil
	}
	cmd := fmt.Sprintf("%s -t mangle -A FIREWALL_MANGLE -m mark --mark %d -m conntrack --ctdir ORIGINAL -m connmark --mark 0 -j CONNMARK --set-mark 0x%x",
		f.ipt, *rule.Fwmark, mark)
	_, err := fwExec(cmd, 10*time.Second, true)
	return err
}
