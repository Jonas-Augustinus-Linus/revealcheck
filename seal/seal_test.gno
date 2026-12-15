package portleaf

import (
	"chain"
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"strings"
	"testing"
	"time"

	revealcheck "gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1"
)

const issuer = address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
const payee = address("g1f4v282mwyhu29afke4vq5r2xzcm6z3ftnugcnv")
const requestID = "abababababababababababababababab"
const file = "1212121212121212121212121212121212121212121212121212121212121212"
const amount = 3500000
const start = 1800000000
const expires = start + 400

// Independently computed with Web Crypto.
const digest = "3c6aa96df6a66e003ec075cacc91977c494addf8de2c64a6a6cf281330996bbc"

func as(who address, seconds int64) {
	testing.SetContext(testing.Context{OriginCaller: who, CurrentRealm: testing.NewUserRealm(who), ChainID: "onyx-1", Height: 125, Time: time.Unix(start+seconds, 0)})
}

func reject(t *testing.T, msg string, f func()) {
	defer func() {
		if v := recover(); v != msg {
			t.Fatalf("expected %s got %v", msg, v)
		}
	}()
	f()
}

func TestSeal(cur realm, t *testing.T) {
	as(initialHolder, 0)
	if escrow != chain.PackageAddress(sealRealm) || GetDecimals() != 0 || GetSymbol() != "LEAF" || TotalSupply() != 10 || BalanceOf(initialHolder) != 10 {
		t.Fatal("initial supply")
	}
	Transfer(cross(cur), issuer, 4)
	if BalanceOf(initialHolder) != 6 || Render("balance/"+issuer.String()) != "4" || TotalSupply() != 10 {
		t.Fatal("credit transfer")
	}
	poll := revealcheck.Create(cross(cur), "PL "+digest, 60, 60)
	reject(t, "poll binding mismatch", func() { open(payee, requestID, issuer, file, payee, amount, expires, poll) })
	reject(t, "poll binding mismatch", func() { open(initialHolder, requestID, issuer, file, payee, amount+1, expires, poll) })
	Open(cross(cur), requestID, issuer, file, payee, amount, expires, poll)
	reject(t, "request already exists", func() { open(initialHolder, requestID, issuer, file, payee, amount, expires, poll+1) })
	path := "receipt/" + initialHolder.String() + "/" + requestID
	prefix := "ps1|onyx-1|" + sealRealm + "|" + voteRealm + "|" + initialHolder.String() + "|" + requestID + "|" + issuer.String() + "|" + file + "|" + payee.String() + "|ugnot|3500000|1800000400|" + strconv.Itoa(poll) + "|" + digest + "|"
	if Render(path) != prefix+"0" || Render("funding/"+initialHolder.String()+"/"+requestID) != "pf1|"+digest+"|issuer|0" {
		t.Fatal(Render(path))
	}

	salt := strings.Repeat("a", 64)
	h := sha256.Sum256([]byte("revealcheck/v1|onyx-1|" + voteRealm + "|" + strconv.Itoa(poll) + "|" + initialHolder.String() + "|no|" + salt))
	revealcheck.Commit(cross(cur), poll, 0, hex.EncodeToString(h[:]))
	as(initialHolder, 60)
	revealcheck.Reveal(cross(cur), poll, "no", salt)
	as(issuer, 119)
	reject(t, "wrong poll phase", func() { issue(issuer, initialHolder, requestID, file, payee, amount) })
	as(issuer, 120)
	reject(t, "issuer required", func() { issue(initialHolder, initialHolder, requestID, file, payee, amount) })
	reject(t, "terms mismatch", func() { issue(issuer, initialHolder, requestID, strings.Repeat("0", 64), payee, amount) })
	reject(t, "terms mismatch", func() { issue(issuer, initialHolder, requestID, file, issuer, amount) })
	reject(t, "terms mismatch", func() { issue(issuer, initialHolder, requestID, file, payee, amount-1) })
	if BalanceOf(issuer) != 4 || TotalSupply() != 10 || Render(path) != prefix+"0" {
		t.Fatal("failed issue had side effects")
	}
	Issue(cross(cur), initialHolder, requestID, file, payee, amount)
	reject(t, "already issued", func() { issue(issuer, initialHolder, requestID, file, payee, amount) })
	if Render(path) != prefix+"1800000120" || BalanceOf(issuer) != 3 || TotalSupply() != 9 {
		t.Fatal("atomic burn and receipt")
	}
	if Render("usage") != "pu1|1|0|0|0" || Render("funding/"+initialHolder.String()+"/"+requestID) != "pf1|"+digest+"|issuer|1800000120" {
		t.Fatal("issuer payment accounting")
	}
	reject(t, "already funded or issued", func() { sponsor(initialHolder, requestID, digest) })
}

func TestUnopenedAndExpired(cur realm, t *testing.T) {
	as(initialHolder, 0)
	id := strings.Repeat("c", 32)
	r := review{owner: initialHolder, id: id, issuer: initialHolder, fileHash: file, payee: payee, amount: amount, expires: expires}
	poll := revealcheck.Create(cross(cur), "PL "+r.hash(), 60, 60)
	Open(cross(cur), id, initialHolder, file, payee, amount, expires, poll)
	before := TotalSupply()
	attempt := func() { issue(initialHolder, initialHolder, id, file, payee, amount) }
	revealcheck.Commit(cross(cur), poll, 0, file)
	as(initialHolder, 120)
	reject(t, "invalid or empty tally", attempt)
	as(initialHolder, 400)
	reject(t, "request expired", attempt)
	if requests[key(initialHolder, id)].issuedAt != 0 || TotalSupply() != before {
		t.Fatal("failed issue changed state")
	}
}

func TestBindingRules(cur realm, t *testing.T) {
	as(initialHolder, 0)
	id := strings.Repeat("4", 32)
	r := review{owner: initialHolder, id: id, issuer: payee, fileHash: file, payee: payee, amount: amount, expires: start + 120}
	short := revealcheck.Create(cross(cur), "PL "+r.hash(), 60, 60)
	reject(t, "deadline must follow poll close", func() { open(initialHolder, id, payee, file, payee, amount, r.expires, short) })
	r.expires = expires
	poll := revealcheck.Create(cross(cur), "PL "+r.hash(), 60, 60)
	as(initialHolder, 60)
	reject(t, "wrong poll phase", func() { open(initialHolder, id, payee, file, payee, amount, expires, poll) })
	if Render("receipt/"+initialHolder.String()+"/"+id) != "missing" {
		t.Fatal("rejected poll left a request")
	}
}

func TestCreditLimits(t *testing.T) {
	as(initialHolder, 0)
	before := BalanceOf(initialHolder)
	reject(t, "invalid transfer", func() { transfer(initialHolder, initialHolder, 1) })
	reject(t, "invalid transfer", func() { transfer(initialHolder, "broken", 1) })
	reject(t, "invalid transfer", func() { transfer(initialHolder, issuer, 0) })
	reject(t, "invalid transfer", func() { transfer(initialHolder, issuer, -1) })
	reject(t, "invalid transfer", func() { transfer(initialHolder, issuer, before+1) })
	if BalanceOf(initialHolder) != before || Render("balance/not-an-address") != "missing" {
		t.Fatal("rejected transfer or invalid query")
	}
	testing.SetOriginSend(chain.Coins{chain.NewCoin("ugnot", 1)})
	reject(t, "do not attach funds", noPayment)
}

func TestInputValidation(t *testing.T) {
	as(initialHolder, 0)
	id := strings.Repeat("d", 32)
	reject(t, "invalid request", func() { open(initialHolder, "id", issuer, file, payee, amount, expires, 1) })
	reject(t, "invalid request", func() { open(initialHolder, id, "bad", file, payee, amount, expires, 1) })
	reject(t, "invalid request", func() { open(initialHolder, id, issuer, strings.Repeat("A", 64), payee, amount, expires, 1) })
	reject(t, "invalid request", func() { open(initialHolder, id, issuer, file, payee, maxSafe+1, expires, 1) })
	reject(t, "invalid request", func() { open(initialHolder, id, issuer, file, payee, 0, expires, 1) })
	reject(t, "invalid request", func() { open(initialHolder, id, issuer, file, payee, amount, start, 1) })
	reject(t, "invalid request", func() { open(initialHolder, id, issuer, file, payee, amount, expires, 0) })
}

func TestEmptyBalance(cur realm, t *testing.T) {
	as(initialHolder, 0)
	id := strings.Repeat("e", 32)
	r := review{owner: initialHolder, id: id, issuer: payee, fileHash: file, payee: payee, amount: amount, expires: expires}
	poll := revealcheck.Create(cross(cur), "PL "+r.hash(), 60, 60)
	Open(cross(cur), id, payee, file, payee, amount, expires, poll)
	as(payee, 120)
	reject(t, "insufficient LEAF", func() { issue(payee, initialHolder, id, file, payee, amount) })
}

func TestOwnerAndNetworkIsolation(cur realm, t *testing.T) {
	id := strings.Repeat("8", 32)
	r := review{owner: initialHolder, id: id, issuer: issuer, fileHash: file, payee: payee, amount: amount, expires: expires}
	as(initialHolder, 0)
	onyx := r.hash()
	poll := revealcheck.Create(cross(cur), "PL "+onyx, 60, 60)
	Open(cross(cur), id, issuer, file, payee, amount, expires, poll)
	testing.SetContext(testing.Context{OriginCaller: issuer, CurrentRealm: testing.NewUserRealm(issuer), ChainID: "gnoland-1", Height: 125, Time: time.Unix(start+120, 0)})
	reject(t, "terms mismatch", func() { issue(issuer, initialHolder, id, file, payee, amount) })

	r.owner = payee
	as(payee, 0)
	if r.hash() == onyx {
		t.Fatal("owner not in digest")
	}
	second := revealcheck.Create(cross(cur), "PL "+r.hash(), 60, 60)
	Open(cross(cur), id, issuer, file, payee, amount, expires, second)
	if requests[key(initialHolder, id)].poll != poll || requests[key(payee, id)].poll != second {
		t.Fatal("requests crossed owner namespaces")
	}
}

func TestMalformedPoll(t *testing.T) {
	r := review{poll: 3, digest: digest, expires: expires}
	title := "### Poll 3 · PL " + digest + "\n\n**closed** · "
	window := "\n\nReveal from 2027-01-15T08:01:00Z until 2027-01-15T08:02:00Z\n\n"
	reject(t, "invalid tally", func() { r.checkPoll(title+"2 sealed · X yes · 0 no"+window, "closed") })
	reject(t, "invalid or empty tally", func() { r.checkPoll(title+"2 sealed · 2 yes · 1 no"+window, "closed") })
	reject(t, "invalid poll window", func() {
		r.checkPoll(title+"2 sealed · 1 yes · 0 no"+strings.Replace(window, "08:02:00", "08:01:05", 1), "closed")
	})
	reject(t, "poll binding mismatch", func() { r.checkPoll("Poll not found", "voting") })
}

// Make and bind a real RevealCheck poll. The request owner is also the voter.
func openSponsoredFixture(cur realm, r *review) {
	as(r.owner, 0)
	r.digest = r.hash()
	r.poll = revealcheck.Create(cross(cur), "PL "+r.digest, 60, 60)
	Open(cross(cur), r.id, r.issuer, r.fileHash, r.payee, r.amount, r.expires, r.poll)
}

// Gno's tests share the initialized ledger. Check exact deltas so each
// sponsorship case also runs in isolation under -run.
func usageBaseline() func(int64, int64, int64) string {
	consumed := sponsored
	returned := refunded
	direct := supply - TotalSupply() - consumed
	return func(burned, held, released int64) string {
		return "pu1|" + strconv.FormatInt(direct, 10) + "|" + strconv.FormatInt(consumed+burned, 10) + "|" + strconv.FormatInt(held, 10) + "|" + strconv.FormatInt(returned+released, 10)
	}
}

func TestSponsoredIssue(cur realm, t *testing.T) {
	usage := usageBaseline()
	oldSupply, oldBalance := TotalSupply(), BalanceOf(initialHolder)
	r := review{owner: initialHolder, id: strings.Repeat("f", 32), issuer: payee, fileHash: file, payee: issuer, amount: amount, expires: expires}
	openSponsoredFixture(cur, &r)
	keyPath := key(r.owner, r.id)
	path := "funding/" + keyPath
	before := Render("receipt/" + keyPath)
	if Render(path) != "pf1|"+r.digest+"|issuer|0" || Render("usage") != usage(0, 0, 0) {
		t.Fatal("new requests must default to issuer charging")
	}
	reject(t, "request mismatch", func() { sponsor(r.issuer, r.id, r.digest) })
	reject(t, "request mismatch", func() { sponsor(r.owner, r.id, file) })
	testing.SetContext(testing.Context{OriginCaller: r.owner, CurrentRealm: testing.NewUserRealm(r.owner), ChainID: "gnoland-1", Height: 300, Time: time.Unix(start, 0)})
	reject(t, "request mismatch", func() { sponsor(r.owner, r.id, r.digest) })
	as(r.owner, 0)
	reject(t, "request mismatch", func() { sponsor(r.owner, requestID, r.digest) })
	Sponsor(cross(cur), r.id, r.digest)
	reject(t, "already funded or issued", func() { sponsor(r.owner, r.id, r.digest) })
	reject(t, "request still active", func() { reclaim(r.owner, r.id) })
	reject(t, "no reservation", func() { reclaim(r.issuer, r.id) })
	reject(t, "issuer required", func() { issue(r.owner, r.owner, r.id, file, r.payee, amount) })
	reject(t, "wrong poll phase", func() { issue(r.issuer, r.owner, r.id, file, r.payee, amount) })
	if Render(path) != "pf1|"+r.digest+"|reserved|0" || Render("receipt/"+keyPath) != before ||
		Render("usage") != usage(0, 1, 0) || BalanceOf(r.owner) != oldBalance-1 || BalanceOf(escrow) != 1 || TotalSupply() != oldSupply {
		t.Fatal("reservation must hold exactly one credit")
	}

	salt := strings.Repeat("b", 64)
	h := sha256.Sum256([]byte("revealcheck/v1|onyx-1|" + voteRealm + "|" + strconv.Itoa(r.poll) + "|" + r.owner.String() + "|yes|" + salt))
	revealcheck.Commit(cross(cur), r.poll, 0, hex.EncodeToString(h[:]))
	as(r.owner, 60)
	revealcheck.Reveal(cross(cur), r.poll, "yes", salt)
	as(r.issuer, 120)
	reject(t, "terms mismatch", func() { issue(r.issuer, r.owner, r.id, digest, r.payee, amount) })
	if BalanceOf(r.issuer) != 0 || BalanceOf(escrow) != 1 {
		t.Fatal("issuer needs no credits and mismatch cannot consume reservation")
	}
	Issue(cross(cur), r.owner, r.id, file, r.payee, amount)
	reject(t, "already issued", func() { issue(r.issuer, r.owner, r.id, file, r.payee, amount) })
	as(r.owner, 400)
	reject(t, "no reservation", func() { reclaim(r.owner, r.id) })
	if Render(path) != "pf1|"+r.digest+"|sponsored|1800000120" ||
		Render("usage") != usage(1, 0, 0) || BalanceOf(escrow) != 0 || BalanceOf(r.owner) != oldBalance-1 || BalanceOf(r.issuer) != 0 || TotalSupply() != oldSupply-1 {
		t.Fatal("sponsored issue must burn once from escrow")
	}
}

func TestReservationIsolation(cur realm, t *testing.T) {
	usage := usageBaseline()
	oldSupply := TotalSupply()
	as(initialHolder, 0)
	Transfer(cross(cur), issuer, 2)
	aBalance, bBalance := BalanceOf(initialHolder), BalanceOf(issuer)
	a := review{owner: initialHolder, id: strings.Repeat("1", 32), issuer: payee, fileHash: file, payee: issuer, amount: amount, expires: expires}
	b := a
	b.owner = issuer
	openSponsoredFixture(cur, &a)
	Sponsor(cross(cur), a.id, a.digest)
	openSponsoredFixture(cur, &b)
	reject(t, "request mismatch", func() { sponsor(b.owner, b.id, a.digest) })
	reject(t, "no reservation", func() { reclaim(b.owner, b.id) })
	reject(t, "insufficient LEAF", func() { issue(b.issuer, b.owner, b.id, file, b.payee, amount) })
	Sponsor(cross(cur), b.id, b.digest)
	as(a.owner, 120)
	reject(t, "invalid or empty tally", func() { issue(a.issuer, a.owner, a.id, file, a.payee, amount) })
	if Render("usage") != usage(0, 2, 0) || BalanceOf(escrow) != 2 {
		t.Fatal("empty poll or unrelated issue consumed a credit")
	}
	as(a.owner, 400)
	reject(t, "request expired", func() { issue(a.issuer, a.owner, a.id, file, a.payee, amount) })
	reject(t, "no reservation", func() { reclaim(a.issuer, a.id) })
	Reclaim(cross(cur), a.id)
	reject(t, "no reservation", func() { reclaim(a.owner, a.id) })
	reject(t, "already funded or issued", func() { sponsor(a.owner, a.id, a.digest) })
	if Render("funding/"+key(a.owner, a.id)) != "pf1|"+a.digest+"|refunded|0" ||
		Render("funding/"+key(b.owner, b.id)) != "pf1|"+b.digest+"|reserved|0" ||
		Render("usage") != usage(0, 1, 1) || BalanceOf(a.owner) != aBalance ||
		BalanceOf(b.owner) != bBalance-1 || TotalSupply() != oldSupply {
		t.Fatal("refund crossed owner namespaces")
	}
	as(b.owner, 401)
	Reclaim(cross(cur), b.id)
	if Render("usage") != usage(0, 0, 2) || BalanceOf(b.owner) != bBalance || BalanceOf(escrow) != 0 {
		t.Fatal("remaining reservation was not returned to its owner")
	}
}

func TestReservationLimits(cur realm, t *testing.T) {
	usage := usageBaseline()
	oldBalance := BalanceOf(initialHolder)
	r := review{owner: initialHolder, id: strings.Repeat("2", 32), issuer: issuer, fileHash: file, payee: payee, amount: amount, expires: start + maxReservation + 1}
	openSponsoredFixture(cur, &r)
	if Render("funding/"+key(payee, r.id)) != "missing" || Render("funding/"+key(r.owner, "bad")) != "missing" || Render("usage/extra") != "missing" {
		t.Fatal("invalid lookup")
	}
	reject(t, "invalid transfer", func() { transfer(r.owner, escrow, 1) })
	reject(t, "outside sponsorship window", func() { sponsor(r.owner, r.id, r.digest) })
	as(r.owner, 1)
	Sponsor(cross(cur), r.id, r.digest)
	reject(t, "invalid transfer", func() { transfer(escrow, r.issuer, 1) })
	if BalanceOf(escrow) != 1 || BalanceOf(r.owner) != oldBalance-1 {
		t.Fatal("30-day boundary must permit exactly one reservation")
	}

	other := r
	other.owner = payee
	other.expires = expires
	openSponsoredFixture(cur, &other)
	reject(t, "insufficient LEAF", func() { sponsor(other.owner, other.id, other.digest) })
	as(other.owner, 400)
	reject(t, "outside sponsorship window", func() { sponsor(other.owner, other.id, other.digest) })
	if Render("usage") != usage(0, 1, 0) {
		t.Fatal("bad sponsor altered balances")
	}
	as(r.owner, maxReservation+1)
	Reclaim(cross(cur), r.id)
	if BalanceOf(r.owner) != oldBalance || Render("usage") != usage(0, 0, 1) {
		t.Fatal("30-day refund")
	}
}
