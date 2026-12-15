// Portleaf Seal records an issuer's review. No money moves through this realm.
package portleaf

import (
	"chain/runtime"
	"chain/runtime/unsafe"
	"crypto/sha256"
	"encoding/hex"
	"strconv"
	"strings"
	"time"

	"gno.land/p/nt/grc20/v0"
)

const sealRealm = "gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/portleaf/v1"
const voteRealm = "gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1"
const initialHolder = address("g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr")
const maxSafe = 9007199254740991

// Ten indivisible demo credits. No deposits, approvals, or mint function.
var token *grc20.Token
var ledger *grc20.PrivateLedger

func init(cur realm) {
	token, ledger = grc20.NewToken("Portleaf Demo", "LEAF", 0, 0, cur)
	if err := ledger.Mint(initialHolder, 10); err != nil {
		panic(err)
	}
}

func validWallet(a address) bool {
	return len(a.String()) == 40 && a.IsValid() && strings.ToLower(a.String()) == a.String()
}

type review struct {
	owner, issuer, payee      address
	id, fileHash, digest      string
	amount, expires, issuedAt int64
	poll                      int
}

var requests = make(map[string]*review)

func wallet(cur realm) address {
	if !cur.IsCurrent() || cur.PkgPath() != sealRealm || !cur.Previous().IsUserCall() {
		panic("direct wallet call required")
	}
	noPayment()
	return cur.Previous().Address()
}

func noPayment() {
	if len(unsafe.OriginSend()) != 0 {
		panic("do not attach funds")
	}
}

func lowerHex(s string, size int) bool {
	if len(s) != size {
		return false
	}
	for i := 0; i < len(s); i++ {
		c := s[i]
		if !(c >= '0' && c <= '9' || c >= 'a' && c <= 'f') {
			return false
		}
	}
	return true
}

func GetName() string             { return token.GetName() }
func GetSymbol() string           { return token.GetSymbol() }
func GetDecimals() int            { return token.GetDecimals() }
func BalanceOf(who address) int64 { return token.BalanceOf(who) }
func TotalSupply() int64          { return token.TotalSupply() }

func Transfer(cur realm, to address, amount int64) {
	transfer(wallet(cur), to, amount)
}

func transfer(from, to address, amount int64) {
	if !validWallet(to) || from == to || amount <= 0 || amount > BalanceOf(from) {
		panic("invalid transfer")
	}
	if err := ledger.Transfer(from, to, amount); err != nil {
		panic(err)
	}
}

func (r *review) fields() []string {
	return []string{
		runtime.ChainID(), sealRealm, voteRealm,
		r.owner.String(), r.id, r.issuer.String(), r.fileHash,
		r.payee.String(), "ugnot", strconv.FormatInt(r.amount, 10), strconv.FormatInt(r.expires, 10),
	}
}

func (r *review) hash() string {
	sum := sha256.Sum256([]byte("portleaf/v1|" + strings.Join(r.fields(), "|")))
	return hex.EncodeToString(sum[:])
}

func key(owner address, id string) string { return owner.String() + "/" + id }

// Open binds the already-created RevealCheck poll to one immutable request.
// The title commits to the terms, including the opener. The poll ID is pinned here.
func Open(cur realm, id string, issuer address, fileHash string, payee address, amount, expires int64, poll int) {
	open(wallet(cur), id, issuer, fileHash, payee, amount, expires, poll)
}

func open(owner address, id string, issuer address, fileHash string, payee address, amount, expires int64, poll int) {
	if !lowerHex(id, 32) || !lowerHex(fileHash, 64) ||
		!validWallet(issuer) || !validWallet(payee) || amount <= 0 || amount > maxSafe ||
		expires <= time.Now().Unix() || expires > maxSafe || poll <= 0 || poll > maxSafe {
		panic("invalid request")
	}
	k := key(owner, id)
	if requests[k] != nil {
		panic("request already exists")
	}
	r := &review{owner: owner, id: id, issuer: issuer, fileHash: fileHash, payee: payee, amount: amount, expires: expires, poll: poll}
	r.digest = r.hash()
	r.requirePoll("voting")
	requests[k] = r
}

// Issue burns one unit only after every check succeeds. The file is hashed by
// the issuer's browser. This verifies the declared digest, not custody or payment.
func Issue(cur realm, owner address, id, fileHash string, payee address, amount int64) {
	issue(wallet(cur), owner, id, fileHash, payee, amount)
}

func issue(signer, owner address, id, fileHash string, payee address, amount int64) {
	if !lowerHex(id, 32) {
		panic("invalid id")
	}
	r := requests[key(owner, id)]
	if r == nil || signer != r.issuer {
		panic("issuer required")
	}
	if r.issuedAt != 0 {
		panic("already issued")
	}
	now := time.Now().Unix()
	if now <= 0 || now >= r.expires {
		panic("request expired")
	}
	if fileHash != r.fileHash || payee != r.payee || amount != r.amount || r.hash() != r.digest {
		panic("terms mismatch")
	}
	if BalanceOf(signer) < 1 {
		panic("insufficient LEAF")
	}
	r.requirePoll("closed")
	if err := ledger.Burn(signer, 1); err != nil {
		panic(err)
	}
	r.issuedAt = now
}

// Render serves an immutable record after issuance. issuedAt is zero until issue,
// including if the unissued request has expired.
func Render(path string) string {
	p := strings.Split(path, "/")
	if len(p) == 2 && p[0] == "balance" && validWallet(address(p[1])) {
		return strconv.FormatInt(BalanceOf(address(p[1])), 10)
	}
	if len(p) == 3 && p[0] == "receipt" && validWallet(address(p[1])) && lowerHex(p[2], 32) {
		r := requests[key(address(p[1]), p[2])]
		if r != nil {
			return "ps1|" + strings.Join(r.fields(), "|") + "|" + strconv.Itoa(r.poll) + "|" + r.digest + "|" + strconv.FormatInt(r.issuedAt, 10)
		}
	}
	if path != "" {
		return "missing"
	}
	return "# Portleaf Seal\n\nThese review records do not confirm payment. " +
		strconv.FormatInt(TotalSupply(), 10) + " of 10 demo LEAF remain.\n\n" +
		"Read :balance/ADDRESS or :receipt/OWNER/ID. Do not send funds, files or private voting backups.\n"
}
