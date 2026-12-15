# RevealCheck

[English](https://jonas-augustinus-linus.github.io/revealcheck/) · [Français](https://jonas-augustinus-linus.github.io/revealcheck/?lang=fr) · [Deutsch](https://jonas-augustinus-linus.github.io/revealcheck/?lang=de) · [Español](https://jonas-augustinus-linus.github.io/revealcheck/?lang=es) · [한국어](https://jonas-augustinus-linus.github.io/revealcheck/?lang=ko)

[Offline version](https://jonas-augustinus-linus.github.io/revealcheck/revealcheck-offline.html) · [49-second demo](https://jonas-augustinus-linus.github.io/revealcheck/demo.mp4) · [Tests](https://github.com/Jonas-Augustinus-Linus/revealcheck/actions/workflows/test.yml)

You change a vote. The second backup downloads, then you cancel the signature. On a new computer both files look valid. **Which one still opens the vote?**

RevealCheck compares each backup with the accepted public commitment. When the second signature was cancelled, A still matches. When the second vote landed, B matches. When the public record is unavailable, keep both.

![The local verifier comparing two backup files](examples/preview.png)

## Portleaf Seal

[Web demo](https://odung-sol.github.io/portleaf-seal/) · [한국어 안내 및 protocol guide](PORTLEAF.md) · [설계 리서치](LEAF-research-KO.md) · [Signer review](DEPLOY-SEAL.md)

Compare a reviewed document with the recipient and amount on a Portleaf dev receipt. A separate Gno realm binds the terms to a RevealCheck poll and consumes one demo LEAF for a completed review. An owner can sponsor that credit and reclaim it on unissued expiry. There are ten non-replenishing demo credits. File checks are free. This feature does not confirm payments. The local simulation runs without a wallet or public deployment. Open the Reserve tab to try a hypothetical buyback and treasury burn, then undo each step.

## Try it without a wallet

1. Switch between **Update cancelled**, **Vote updated** and **Record unavailable** on the Demo tab. These are simulations.
2. Open **Verify files → Paste hash → Load the example pair**. Click each file to inspect the full SHA-256 comparison. Picking your own files replaces all practice files and removes the example reference. A hash you enter yourself stays in place.
3. In [Gno replay](https://jonas-augustinus-linus.github.io/revealcheck/?view=replay), select each recorded block to see which file matches. Choose **Verify these files** to take that pair and its public hash into the verifier.
4. For an independent test, save [vote A](examples/gnodev/vote-A.json) and [vote B](examples/gnodev/vote-B.json) and select both in **Verify files**. The following hashes are from [signed calls on a local gnodev chain](examples/gnodev/receipts.txt).

| Public checkpoint | SHA-256 | Match |
| --- | --- | --- |
| Block 25, revision 1 | `6076f531d1a0a7dbb55f140a8fb40aa76e4801ce01b41003ce082e49129890de` | A |
| Block 27, revision 2 | `3ece67562e5f1cb4846c07eb2a031ca6e9168ce5e61213af860cafba8eb64870` | B |

The local run accepted B at block 85. A stale revision, opening A after replacement and a duplicate opening each failed simulation. All sample secrets are deliberately public. Never use them for a private vote.

## Check an existing Onyx app

In **Verify files → Read chain**, choose an app. For the two external apps, select **Fill in a public example**, then **Load public record** to test a real public lookup. No account, extension or file is required for this step. Add up to 20 backups to compare them locally. Open a file's details to compare the full hashes.

| App | Public fields sent after you press Load | What stays local |
| --- | --- | --- |
| [Chapter v2](https://jonas-augustinus-linus.github.io/revealcheck/?view=chapter) | Organization and election, for example `chapter-demo` and `5` | Match the voter in a Chapter TXT backup against the [ballots table](https://github.com/AGAkodi/Chapter/blob/a979b9f9617abaf272aeb0e6880f8c4d8cd8b9b5/r/chapter/render.gno#L364-L390). |
| [Hushbid House v1](https://jonas-augustinus-linus.github.io/revealcheck/?view=hushbid) | Lot number, for example `4` | Match the bidder in a single JSON receipt against public hashes from [GetBid](https://github.com/hoangthongnguyen06/hushbid/blob/db2706e1af0bb264164de6984c9fc03d26813400/gno.land/p/g1gk2pslhmpps3net7957gm64tw3lu97dw20jrnz/sealedauction/v1/sealedauction.gno#L356-L365). |

The [reader](docs/partners.js) requests the whole public board from two Onyx RPCs using a common recent height. Their complete responses must agree. The displayed height is the lower reported tip. A query may return current state even when a height was specified. This is a consistency check, without a cryptographic proof of the block. Conflicting, unavailable, incomplete or unfamiliar responses give no verdict. Use **Paste hash** with a separately trusted commitment if a node is offline. Live verdicts expire after one minute.

Chapter's file format omits the chain and realm. A match only shows that the same commitment appears on the selected Onyx deployment. For Hushbid, live checks require the original House path and `onyx-1` in the receipt. The digest omits those fields, so also check the original site. Other deployments, billboard auctions and lots with more than 50 bids are outside this reader's scope. A matching hash cannot validate deposits, deadlines or eligibility.

### Low-bandwidth and offline use

English is the default at the root URL. The header lets you change languages without losing the selected files. The site loads the selected language pack on demand, fetches the external reader only when selected and requests a captioned walkthrough when you press **Watch demo**. It uses no CDN, external font service or automatic blockchain lookup.

Save **Offline version** from the footer and open the downloaded HTML file in a modern browser. It includes all five languages, saved local blocks, the Onyx practice backup generator and the manual verifier. It does not contact any RPC or play the online videos. Obtain a current public commitment separately before comparing your files. The offline copy does not update itself.

## Deployment

| Component | Where to check |
| --- | --- |
| Web | [GitHub Pages](https://jonas-augustinus-linus.github.io/revealcheck/) · five languages · local file processing |
| Onyx, `onyx-1` | [Realm](https://onyx.testnets.gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1) · [GPAS status](https://gpas.latest.testnets.gno.land/?path=gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1) |
| Package transaction | Height `1800764` · hash `m/Zh3rG9EosZdCN9AXzUtrYnkiC2Hqn0EVvdm/BnG5o=` |
| Mainnet, `gnoland-1` | Not deployed at this release · [Check the registry](https://jonas-augustinus-linus.github.io/revealcheck/?view=mainnet) |

The testnet accepted the package on December 12, 2026. Its initial state was `inert`, awaiting an approver. While pending, the realm page can return 404. Open **New ballot → Check Onyx activation** for a fresh registry read. It checks the chain ID and sync status before requesting package metadata at a recent block. Conflicting fresh answers leave the status unconfirmed. Only a live package can accept votes. Demo and manual verification work without a live realm.

```sh
# Check both public registries and the rendered pages of active realms.
# Exits 1 if either is absent, pending or cannot be verified.
npm run readiness

# Read-only check with gnokey
./scripts/status.sh
# Or use the official node
RPC=https://rpc.onyx.testnets.gno.land:443 ./scripts/status.sh
```

### Verify network and poll

Onyx is the default. Select the network at the top of **New ballot** or under **Verify files → Read chain**. The mainnet generator stays locked until a fresh activation check succeeds. The app never submits, signs, or switches a wallet. Check your wallet's network separately. An Onyx backup cannot open a mainnet commitment, even for the same account and poll number.

Network selection alone makes no request. Use **Check activation** to query the public package path, or **Read commitment** to query the public vote. Switching networks discards earlier live results and unsigned drafts. The verifier retains selected files for comparison. A matching manual hash only confirms equality to the supplied value. It cannot establish network, identity or uncommitted receipt metadata.

### Run a test vote on an active deployment

Use an Onyx test wallet. No coins should be attached to calls. Network fees and storage deposits apply.

1. On Gnoweb, select **Actions → Create**. Use `Extend library hours?` with voting and opening windows of 300 seconds each. Read the poll number from the result. Polls are open to any address. Each window can last from 60 seconds to seven days.
2. In **New ballot**, enter that poll number and your public address. Choose yes or no, then save the private JSON. Select **Check file** and reopen the download to verify it on your device. The browser does not sign transactions.
3. On Gnoweb, call **Commit** with the poll number, expected revision `0` and only the 64-character hash. Sign with that same wallet. For a replacement, save another file and use the current revision instead of zero. A conflicting update is rejected.
4. In **Verify files → Read chain** select **Onyx testnet**, then enter the poll and voter. Request the commitment, then select the files. Check the phase, revision, block and reveal status. A match only means the hash matches at that checkpoint.
5. During the reveal window, call **Reveal** once with the poll number, `choice` and `salt` from the matching JSON. Revealing publishes both. Never send a candidate opening to a remote node for a trial run. Even failed transactions or simulations can disclose it.

### What is checked

- The [realm](realm/ballot.gno) keeps one current hash per poll and caller. Mutating calls require a direct wallet caller. The tally changes only on a valid, first reveal within the opening window.
- The [public read interface](realm/render.gno) serves `:poll/ID` and `:proof/ID/ADDRESS`. The latter returns `rc1|chain|poll|voter|revision|hash|opened|phase|height`. The label “proof” describes a readable receipt. This is an RPC observation, not an independently verified consensus proof.
- The [browser](docs/core.js) computes the lowercase SHA-256 digest of UTF-8 fields joined by literal pipes. For RevealCheck use `revealcheck/v1|chain|realm|poll|voter|choice|salt`, with canonical decimal poll ID, lowercase yes/no and 32 random bytes encoded as 64 lowercase hex characters.
- Manual comparison also understands [Chapter v1](https://github.com/AGAkodi/Chapter/blob/9732a3d0bcbf68ba0f9da7d32bdf1b22d4e96a10/web/helper.js#L233-L250) TXT and a single [Hushbid v1](https://github.com/hoangthongnguyen06/hushbid/blob/db2706e1af0bb264164de6984c9fc03d26813400/web/index.html#L655-L681) JSON receipt with a saved hash and decimal string lot and bid. Confirm the correct realm, chain and voter separately. For manual checks bring a trusted public hash. Online board reads are optional.
- No file upload, third-party scripts, analytics, or browser storage. The optional [live read](docs/network.js) sends your entered public poll number and address to the selected network’s RPC providers. The [official networks](https://docs.gno.land/resources/gnoland-networks/) use distinct chain IDs. Onyx has two configured providers. Mainnet currently uses the single official endpoint. It checks the chain ID, sync state, node time, block height and proof shape. One fresh provider suffices. Conflicting fresh results, including an explicit missing poll, suppress the verdict. A live result expires after one minute. Nodes can lag or return incorrect data.
- This is a hackathon prototype. It cannot recover a missing salt or guarantee eligibility. A lost vote, a malicious browser extension or a compromised host are outside its protection. Use practice data. Never select seed phrases, private keys or wallet backups.

## Reproduce locally

Use Node 22+, Python 3 and the [Gno v1.8.1 toolchain](https://github.com/gnolang/gno/releases/tag/v1.8.1). The frontend has no runtime package dependencies. The built pages are checked into `docs/`. To change the UI, edit `web/`, then rebuild with the pinned version of esbuild. The comparison, network, partner and replay modules in `docs/` are source files. See [browser tests](tests/browser/README.md) for the Playwright suite.

```sh
npm ci --ignore-scripts
npm run build
npm test
npm start
# Open http://localhost:4173
```

```sh
cd realm
gno fmt -diff .
gno lint .
gno test -v .
gnodev local -empty-blocks .
```

For local signing, use the `dev` chain and a development key. Local commitments use `dev` in the hash. The web generator defaults to Onyx. Use the included local fixtures or the library's `prepare('dev', poll, address, choice)` when working locally. Never reuse a test key with funds.

**한국어 안내** · 체험하기에서 수정 취소, 수정 성공, 조회 불가를 선택해 결과를 비교하세요. 파일 검증 → 체인 조회에서 Chapter 선거 또는 Hushbid 경매를 선택하면 주소를 전송하지 않고 기기 안에서 파일을 대조합니다. 해시를 직접 입력하면 네트워크 조회 없이 확인할 수 있습니다. 선택과 비밀값은 실제 공개 시점까지 공유하지 마세요. 투표 준비 화면의 네트워크 선택 메뉴에서 Onyx와 메인넷의 등록 상태를 각각 확인할 수 있습니다. 메인넷 백업은 활성화가 확인된 후에만 만들 수 있습니다.

The page prefers installed Ubuntu fonts. [Ubuntu derivative RevealCheck](docs/ubuntu-license.txt) is a self-hosted Latin subset of Ubuntu with weights 400–700, distributed under the Ubuntu Font Licence 1.0. Browsers that signal data saving or a 2G connection use local fonts only. The offline file uses local fonts for every language.
