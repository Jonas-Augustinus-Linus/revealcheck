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
	if GetDecimals() != 0 || GetSymbol() != "LEAF" || TotalSupply() != 10 || BalanceOf(initialHolder) != 10 {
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
	if Render(path) != prefix+"0" {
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
