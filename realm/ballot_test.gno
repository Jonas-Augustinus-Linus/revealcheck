package revealcheck

import (
	"chain"
	"strconv"
	"strings"
	"testing"
	"time"
)

const path = "gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1"
const alice = address("g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr")
const bob = address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
const a = "0000000000000000000000000000000000000000000000000000000000000001"
const b = "0000000000000000000000000000000000000000000000000000000000000002"

func as(who address, seconds int64) {
	testing.SetContext(testing.Context{OriginCaller: who, CurrentRealm: testing.NewUserRealm(who), ChainID: "onyx-1", Height: 123, Time: time.Unix(1777777777+seconds, 0)})
}
func checkPanic(t *testing.T, msg string, f func()) {
	defer func() {
		if recover() != msg {
			t.Fatalf("expected panic %s", msg)
		}
	}()
	f()
}
func TestVector(t *testing.T) {
	if seal("onyx-1", path, 1, alice, "yes", a) != "72ff622d408417bf7d453928b5529b48cac968d5674da72136e099d4807c6b19" {
		t.Fatal("canonical mismatch")
	}
	if !validAddressText(alice.String()) || validAddressText("bad") {
		t.Fatal("address")
	}
}
func TestRevisionAndWindows(cur realm, t *testing.T) {
	as(alice, 0)
	id := Create(cross(cur), "Test poll?", 60, 60)
	first := seal("onyx-1", path, id, alice, "no", a)
	last := seal("onyx-1", path, id, alice, "yes", b)
	if Commit(cross(cur), id, 0, first) != 1 {
		t.Fatal("first")
	}
	checkPanic(t, "invalid or unchanged commitment", func() { commit(alice, id, 1, first) })
	checkPanic(t, "stale revision", func() { commit(alice, id, 0, last) })
	as(alice, 59)
	Commit(cross(cur), id, 1, last)
	checkPanic(t, "outside reveal window", func() { openVote(alice, path, id, "yes", b) })
	as(alice, 60)
	checkPanic(t, "voting unavailable", func() { commit(alice, id, 2, first) })
	checkPanic(t, "wrong opening", func() { openVote(alice, path, id, "no", a) })
	checkPanic(t, "invalid opening", func() { openVote(alice, path, id, "yes", "short") })
	h, rev, opened, phase := Current(id, alice)
	if h != last || rev != 2 || opened || phase != "reveal" {
		t.Fatal("corrupt state")
	}
	as(bob, 70)
	checkPanic(t, "missing or already opened", func() { openVote(bob, path, id, "yes", b) })
	as(alice, 119)
	Reveal(cross(cur), id, "yes", b)
	checkPanic(t, "missing or already opened", func() { openVote(alice, path, id, "yes", b) })
	if polls[id].yes != 1 || polls[id].no != 0 {
		t.Fatal("wrong tally")
	}
	as(alice, 120)
	checkPanic(t, "outside reveal window", func() { openVote(alice, path, id, "yes", b) })
}

func TestProof(cur realm, t *testing.T) {
	as(alice, 0)
	id := Create(cross(cur), "Test poll?", 60, 60)
	Commit(cross(cur), id, 0, a)
	if !strings.Contains(Render("proof/"+strconv.Itoa(id)+"/"+alice.String()), "|1|"+a+"|false|voting|123") {
		t.Fatal("invalid proof")
	}
	if !strings.Contains(Render(""), "1 sealed") || !strings.Contains(Render("poll/"+strconv.Itoa(id)), "Test poll?") {
		t.Fatal("invalid description")
	}
	if Render("proof/1/garbage") != "missing" {
		t.Fatal("invalid address")
	}
}
func TestRestrictions(cur realm, t *testing.T) {
	as(alice, 0)
	checkPanic(t, "use letters, digits, spaces, ? or -", func() { create("[link]", 60, 60) })
	checkPanic(t, "each window must be 60 to 604800 seconds", func() { create("Fast", 1, 60) })
	id := Create(cross(cur), "Safety", 60, 60)
	checkPanic(t, "invalid or unchanged commitment", func() { commit(alice, id, 0, "ABC") })
	testing.SetOriginSend(chain.Coins{chain.NewCoin("ugnot", 1)})
	checkPanic(t, "do not attach funds", noPayment)
}
