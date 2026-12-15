# Portleaf Seal

[한국어 체험판](docs/seal.html) · [English](docs/seal.html?lang=en) · [Gno source](seal/) · [Test data](examples/seal/)

A reviewer can check whether a file, recipient and amount match the terms committed to a RevealCheck poll. A designated wallet can use one demo LEAF to record that review after the poll closes. The vote is advisory. A review does not authorize a transfer or establish payment.

## 한국어로 체험하기

1. `docs/seal.html`을 브라우저에서 연다. 설치나 계정이 필요 없다. 초안을 선택하면 발급 버튼이 잠긴다. 최종본을 선택하고 금액만 바꿔도 발급되지 않는다.
2. 원래 조건으로 복원하고 연습 기록을 발급한다. 팀 A의 잔액은 4개에서 3개로, 전체 잔량은 10개에서 9개로 줄어든다. 같은 요청의 발급 버튼은 다시 누를 수 없다.
3. **기록 저장**과 **최종본 저장**으로 파일 두 개를 내려받는다. **기록 검증**에서 TXT 기록과 최종본을 연다. 수취 주소와 금액은 아래 연습값으로 확인하거나 [연습용 Portleaf 영수증](examples/seal/practice-portleaf.json)을 선택한다.
4. 최종본 대신 [초안](examples/seal/handbook-v1.txt)을 선택한다. 파일 지문이 달라진다. 모든 파일은 기기에서만 읽는다. 로컬 파일은 누구나 편집할 수 있으므로 실제 결제나 발급의 증거로 쓸 수 없다.

| 항목 | 연습값 |
|---|---|
| 검토 문서 | [handbook-v2.txt](examples/seal/handbook-v2.txt) |
| 수취 주소 | `g1f4v282mwyhu29afke4vq5r2xzcm6z3ftnugcnv` |
| 금액 | 3.5 GNOT (3500000 ugnot) |
| 요청자 | `g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr` |
| 발급 담당자 | `g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5` |

**안건 만들기**에서 Local · dev를 선택하면 Portleaf 개발용 영수증과 대조할 수 있다. 이미 만들어진 영수증에서 문서와 조건을 재확인하는 기능이다. 해당 영수증의 원래 결제나 이전 투표를 소급 인증하지 않는다.

## 주최자가 발급비를 내는 경우

**발급 체험**에서 **B팀이 1 LEAF 후원**을 누른다. B팀의 사용 가능 잔액은 3개에서 2개가 되고, 한 개는 이 안건에만 쓸 수 있다. 전체 수량은 10개다. 최종본으로 발급하면 후원분 1개만 소진된다. A팀 잔액은 4개 그대로다. 다시 초기화한 뒤 후원하고 **미발급 만료 체험 → B팀으로 1 LEAF 회수**를 실행하면 B팀의 잔액이 복구된다. 발급이 끝난 기록은 회수 대상에서 빠진다.

## 모의 매입과 소각

**준비금** 탭은 발급 체험과 별개로 작동한다. 기본값으로 **준비금 정산**을 누른다. 10개 중 6개를 사용한 상황이다. 1개당 1 GNOT를 받았다고 가정하면 사용분 6 GNOT에서 운영비 4 GNOT를 빼고 2 GNOT가 남는다. 그중 25%인 0.5 GNOT를 적립한다. 문서 대금과 아직 쓰지 않은 발급권은 계산에서 뺀다.

1. B팀의 1 LEAF를 0.25 GNOT에 매입한다. 금고에 1개가 들어오고 준비금은 0.25 GNOT 남는다. 전체 잔량은 4개 그대로다.
2. 금고에서 1개를 소각한다. 전체 잔량이 3개가 된다. 매입 후 소각한 물량으로 준비금을 다시 쌓을 수 없다.
3. **한 단계 취소**를 세 번 누르면 매입 전 설정으로 돌아간다. **처음부터**는 입력값까지 초기화한다. 다른 탭을 열면 모의 거래 내역은 사라진다.

검토자 보수를 1 GNOT로 설정하면 준비금은 0.25 GNOT로 줄어든다. 보관 모드에서는 신규 매입이 중단되고 이미 매입한 물량만 별도로 소각할 수 있다.

단가와 적립률은 시연용 가정이다. 자산을 보내거나 시장에서 주문을 내지 않는다. 실제 체인의 거래는 이 화면에서 취소할 수 없다.

## What runs where

| Surface | Behavior |
|---|---|
| Practice | A local simulation with three teams and an advisory tally. Refreshing resets it. Export a ps1 text record and document, then compare in a different browser. No wallet or network. |
| Reserve | An offline calculator uses 1 GNOT per consumed credit, reserves a quarter of positive proceeds after operating costs and reviewer compensation, and rounds down to micro-GNOT. Repurchases use only this budget. A separate treasury burn reduces supply. Undo and reset operate in memory. All amounts are hypothetical. |
| New request | Hash a document locally, choose a Gno owner, issuer and recipient, amount and deadline. Generates a random 128-bit request ID and unsigned instructions for dev or Onyx. The browser never signs. |
| Local file | Read a single ps1 text record or a Portleaf dev receipt JSON. An optional second Portleaf receipt can provide comparison terms for a dev Seal. Payment is always unverified. |
| Read chain | Send only public owner and ID to the chosen network, then read the poll number on the same network. Requires both realms to be active. Two Onyx providers must agree. Mainnet has one provider. The UI drops live results within a minute. RPC replies are observations, not consensus proofs. |
| Gno | The separate Seal module imports the original RevealCheck v1 realm. It binds a poll during voting and checks it again on issuance. The browser-generated draft alone changes nothing. |

The Portleaf application is external. This checkout adds a compatible importer to RevealCheck and does not modify the external application. Supported receipts use the public development export format with a versioned attachment and a recomputable `portleaf/request/v1` reference. Match either the actual attached bytes or a `portleaf.sha256.v1` fingerprint. Compare the reference with the original request independently. A reference is not a signature. A sealed attachment may require the original encrypted bytes. The document size limit is 32 MiB. Receipt files are limited to 64 KiB. Never submit wallet keys or private voting backups here.

## Realm contract

This source does not imply a public deployment. The two module paths in `realm/gnomod.toml` and `seal/gnomod.toml` must be available on **the same chain**. The new realm requires the Gno v1.8.1 examples' GRC20 library and its dependencies. The recorded deployment address is the existing RevealCheck namespace. No key material is included.

1. The GRC20 private ledger starts with 10 indivisible demo units held by the namespace address. `Transfer(to, amount)` accepts a positive integer and a different valid wallet. No public mint, approvals, exchange registration, market value, buybacks or settlement. This is a deliberately restricted GRC20-backed credit ledger, not a general-purpose exchange token.
2. Create a RevealCheck poll named `PL <digest>` with the exact generated lowercase digest. Each voting and reveal period is 60–604800 seconds. The issue deadline must be after both windows.
3. While voting is open, the request owner calls `Open(id, issuer, fileHash, payee, amount, expires, poll)`. ID is 32 lowercase hex digits. Amount is a positive integer in ugnot. Deadline is Unix seconds. Chain, modules, owner, ID and declared terms are committed to the title. The poll ID is assigned after title generation, then pinned by Open. Another owner cannot preempt that request.
4. Optionally, the owner calls `Sponsor(id, digest)` after Open with at most 30 days left. Exactly one credit moves into escrow. It cannot be reassigned or withdrawn early. The issuer needs no LEAF balance on this path. After expiry the owner can call `Reclaim(id)` if the request was never issued. No one can send directly to escrow.
5. Use ordinary RevealCheck Commit and Reveal. The issuer can call `Issue(owner, id, fileHash, payee, amount)` only on a closed poll with at least one disclosed vote, matching terms, a reserved or personally held credit and an unexpired request. A no vote still counts as a review. A successful call burns one unit and records the issue time atomically. Never attach coins. Network gas and storage costs are separate.
6. Use `:receipt/OWNER/ID` to recover the record after a lost response. `:balance/ADDRESS` returns a decimal balance. Replaying issuance cannot burn again for that owner and ID. A new ID is a new request.

7. Read `:funding/OWNER/ID` at the receipt height for `pf1|digest|status|issuedAt`. The statuses are issuer, reserved, sponsored (consumed), and refunded. Downloaded ps1 files omit funding state. Read `:usage` for `pu1|issuerPaid|sponsoredUsed|currentlyReserved|refunded`, in whole credits. The initial supply is fixed at 10. There is no replenishment in this version.

[Signer review](DEPLOY-SEAL.md) · [설계 리서치](LEAF-research-KO.md)

The hash uses UTF-8 with literal pipe separators, canonical decimal integers and lowercase hexadecimal SHA-256. The file hash covers exact bytes, including line endings.

```text
portleaf/v1|chain|sealRealm|voteRealm|owner|id|issuer|fileHash|payee|ugnot|amount|expires
ps1|chain|sealRealm|voteRealm|owner|id|issuer|fileHash|payee|ugnot|amount|expires|poll|digest|issuedAt
```

An unissued request uses issuedAt = 0. The poll number and issue timestamp in a downloaded line are outside the pre-vote digest. Only a separate chain read can corroborate them. The chain verifies a declared hash and the issuer's wallet, not physical possession, identity, membership, file quality or payment. The voter count is per wallet. The poll parser depends on the exact RevealCheck v1 Render format and rejects unexpected formats. Only the original file hash belongs in a Seal request, even when comparing a Portleaf fingerprint wrapper.

## Local verification

Use Node 22+, Gno v1.8.1 on PATH and GNOROOT pointing to the matching unmodified Gno tree. The checked-in HTML can also be opened directly without the build tools.

```sh
npm ci --ignore-scripts
npm run build
npm test
(cd realm && gno fmt -diff . && gno lint . && gno test -v .)
sh scripts/check-seal.sh
(cd simulation && gno fmt -diff . && gno lint . && gno test -v .)
npm start
```

The test script assembles a temporary workspace so Gno resolves both local modules and the pinned libraries together. `TestSeal` exercises the credit transfer, real RevealCheck calls and one-time burn with simulated wallet contexts. No funded key is required. Browser tests use Playwright and Chrome as in [the browser guide](tests/browser/README.md). Run `node --test tests/browser/seal.cjs` with that environment.

### Optional end-to-end test

With the matching `gnokey` and `gnodev` on PATH, run `node scripts/local-seal-smoke.mjs`. Allow about three minutes. The script creates a temporary home, two disposable accounts and a loopback-only dev node. It uses a temporary copy of Seal with a disposable initial holder and a dev-only fixture from `simulation/local-reserve.gno.txt`. The fixture is outside the Seal module. The original realm source is unchanged.

The test transfers one credit, opens a poll and request, reserves a second credit from the owner, checks that early reclaim fails, commits, reveals, verifies rejection of changed terms and duplicate issuance, and checks the recorded receipt. A second scenario uses that single review and zero costs. A pretend budget of 250000 micro-GNOT covers one transfer to the treasury. Supply goes from 10 to 9 on issue, stays at 9 on purchase, and falls to 8 on retirement. No purchase funds change hands. The script stops the node and removes its temporary home on exit. No existing wallet or public RPC is needed.

### Read-only inspection

To inspect both modules on an isolated development node from this checkout, start the following command with an empty temporary key directory. Use Ctrl+C to stop the server. This is a read-only exercise and does not supply the initial holder's signing key.

```sh
keys=$(mktemp -d)
lib="$GNOROOT/examples/gno.land/p/nt"
gnodev local -home "$keys" -no-watch -unsafe-api=false -empty-blocks \
  -node-rpc-listener 127.0.0.1:29631 -web-listener 127.0.0.1:8888 \
  -extra-root "$lib/avl/v0" -extra-root "$lib/cford32/v0" \
  -extra-root "$lib/seqid/v0" -extra-root "$lib/ufmt/v0" \
  -extra-root "$lib/grc20/v0" -extra-root ./realm -extra-root ./seal
```

Open the [local Seal page](http://127.0.0.1:8888/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/portleaf/v1) while gnodev is running. Production RPC queries from the verifier never fall back to this local node.
