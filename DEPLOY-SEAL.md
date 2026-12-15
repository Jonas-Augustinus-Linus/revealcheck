# Portleaf Seal · 서명 전 검토 / Signer review

공개 배포와 수수료는 되돌릴 수 없다. 이 자료는 검토용 소스와 읽기 전용 확인 도구다. 패키지 생성과 확인은 지갑을 열거나 거래를 전송하지 않는다. 네트워크마다 배포와 활성화가 따로 필요하다. 기존 주소 소유자만 자기 장비에서 서명한다. 개인키와 복구 문구는 공유하지 않는다.

Public deployment and fees are irreversible. This archive contains source files, instructions and a read-only checker. Building and checking never access a wallet, sign, or send a transaction. Only the owner of the existing namespace should sign on their own device. Do not share private keys or recovery phrases.

### 서명할 코드의 범위 / Scope of the code

Seal 초기화 시 아래 주소에 정수 단위의 데모 LEAF 10개가 모두 발행된다. 추가 발행 경로가 없어 10개를 다 쓰면 이 버전의 발급은 중단된다. 이 한도가 시연 목적에 맞는지 먼저 확인한다. 발급권을 보낼 수 있고, 요청자는 자기 안건에 한 개를 맡길 수 있다. 만료된 미발급 안건은 요청자가 직접 회수한다. 검토 결과는 지급이나 승인을 뜻하지 않는다. 매입·거래·환전·검토자 보수 지급 코드는 배포하지 않는다.

Seal creates a fixed supply of ten indivisible demo LEAF for the address below. No replenishment is possible. After ten issues, issuance stops. Review this limit before signing. A request owner may reserve a single credit when at most 30 days remain. Only the owner can reclaim it after unissued expiry. Issuance records review regardless of vote direction. The bundle excludes the market simulation and makes no cash payments. The demo code has been tested locally and has no independent security audit.

## 1. 패키지와 주소 / Build and verify

From the reviewed checkout with Node 22+ and Python 3, run the following once. The parent directory must exist. The output directory must be new. The build prints the archive path and SHA-256 digest.

~~~sh
node scripts/prepare-seal.mjs build ../Seal-review
~~~

ZIP의 SHA-256을 신뢰할 수 있는 원본과 대조한다. 압축을 새 폴더에 풀고 Seal-signer 안에서 아래 명령을 실행한다. 두 체인 모두 같은 주소를 쓰지만 상태와 비용은 독립적이다.

Compare the ZIP hash against the independently supplied digest before extracting into a new folder. Review the source against the original checkout. From inside the extracted Seal-signer directory run the checks below. The two chain folders deliberately contain identical source bytes. The network is selected by the chain ID and RPC.

~~~sh
shasum -a 256 -c SHA256SUMS
node scripts/prepare-seal.mjs status onyx-1
node scripts/prepare-seal.mjs status gnoland-1
~~~

| Item | Expected |
|---|---|
| Signer and initial LEAF holder | g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr |
| realm | gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1 |
| seal | gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/portleaf/v1 |
| GRC20 dependency | gno.land/p/nt/grc20/v0 |
| Onyx | onyx-1 · https://rpc.onyx.testnets.gno.land:443 |
| Mainnet | gnoland-1 · https://rpc.gno.land:443 |

An archive hash verifies bytes only when compared with a trusted value. The local manifest alone cannot authenticate the sender. The checker pins the existing address, imports and file list. It checks RPC chain identity and freshness, package status and creator, and compares live app source bytes with the reviewed files. It ignores chain-added metadata after the module declaration. It checks the GRC20 dependency for live status. Both configured Onyx providers must agree. Mainnet has one configured provider. RPC replies are observations. Wallet control, balance, CLA acceptance and approval are outside this check.

## 2. 체인별 순서 / One step at a time

먼저 Onyx에서 확인한다. 예전 RevealCheck가 이미 live이면 다시 올리지 않는다. 목표가 absent일 때만 진행한다. inert 또는 pending이면 GPAS 활성화 결과를 기다리고 재전송하지 않는다. Seal을 올리려면 같은 체인에서 RevealCheck와 GRC20이 모두 live여야 한다. Onyx에서 검증을 마친 다음 메인넷의 각 단계를 별도로 검토한다.

Use one check at a time. On Onyx, if RevealCheck is already live, skip its upload. On a chain with both paths absent, start with realm. An inert package awaits approval or needs operator investigation. A live or pending target must never be uploaded again. After every submission, run status and wait for live with no pending entry. Proceed to seal only with matching live RevealCheck and live GRC20. Verify the complete Onyx rollout before separately approving any mainnet operation. A timeout, inconsistent RPCs or unknown metadata means stop and recheck.

~~~sh
node scripts/prepare-seal.mjs check onyx-1 seal
~~~

~~~sh
node scripts/prepare-seal.mjs check gnoland-1 realm
~~~

~~~sh
node scripts/prepare-seal.mjs check gnoland-1 seal
~~~

## 3. 모의 실행 / Simulation on the signer's machine

각 check가 성공하면 해당 체인의 모의 실행 명령 한 줄을 출력한다. 출력은 자동 실행되지 않는다. gnokey v1.8.1에서 주소와 네트워크를 확인한 후 직접 복사한다. 모의 실행도 RPC에 소스가 전송된다. 공개할 코드만 사용한다. Onyx Seal 예시는 아래와 같다.

Each successful check prints the full simulation command for that exact target. Use the printed command only after verifying the chain, address, module and caps. Use gnokey v1.8.1 with an existing local key matching the public address. Simulation sends the source to the RPC. It can require local signing. Keep the explicit simulation-only flag. Do not pipe the output to a shell. Example for Onyx Seal only.

~~~text
gnokey maketx addpkg -simulate only -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 -pkgpath gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/portleaf/v1 -pkgdir ./onyx-1/seal -gas-wanted 50000000 -gas-fee 100000ugnot -max-deposit 5000000ugnot g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr
~~~

한 건당 예시 모의 한도는 가스 50,000,000, 수수료 100,000 ugnot, 저장 보증금 5,000,000 ugnot다. 실제 견적이나 지출 승인이 아니다. 모의 결과에서 HEIGHT 0, 빈 TX HASH, 가스 권장량, 수수료와 보증금을 확인한다. 잔액 부족, 주소 불일치, CLA 요구, 상한 초과, 모의 실패 시 중단한다.

The illustrative per-transaction caps are 50,000,000 gas, a 100,000 ugnot **flat fee** and a 5,000,000 ugnot storage ceiling. These are simulation inputs, not a quote or spending authority. Check HEIGHT 0, an empty TX HASH, suggested gas, fee, STORAGE FEE and TOTAL TX COST. Storage locks funds separately from the fee. Stop on insufficient funds, a CLA request, unexpected authority, a failed simulation or an exceeded cap. Choose lower reviewed values where possible and rerun simulation with the exact final values. Never attach a send amount.

## 4. 별도 승인 후 수동 서명 / Manual submission only after separate approval

**실제 전송 단계.** 최종 모의 실행 결과와 비용, 네트워크, 수수료, 보증금 상한을 한 건씩 승인한 후에만 진행한다. 동일한 check를 다시 실행해 경로가 여전히 비어 있는지 확인한다. 사용한 최종 모의 명령을 복사해 -simulate only를 -simulate test로 바꾸면 모의 성공 직후 **실제 전송**된다. 이 옵션을 생략해도 기본값이 전송이므로 주의한다.

**This step broadcasts publicly.** Obtain explicit approval for the exact final fee, deposit cap, chain, signer, path and source digest. Recheck the manifest and repeat the same check immediately beforehand. Copy the exact approved final simulation line and manually change only the simulation mode from -simulate only to -simulate test. The latter simulates and then broadcasts on success. Omitting the flag also broadcasts by default. Never run both chains in a loop.

Record the transaction hash and block height. After any lost response, check status and the transaction outcome before any retry. Submission is separate from GPAS activation. A code rollback cannot remove public history or recover the fee.

[Networks](https://docs.gno.land/resources/gnoland-networks/) · [Gas and simulation](https://docs.gno.land/resources/gas-fees/) · [Storage deposits](https://docs.gno.land/resources/storage-deposit/) · [Deployment status](https://docs.gno.land/users/interact-with-gnokey/) · [v1.8.1 addpkg source](https://github.com/gnolang/gno/blob/v1.8.1/gno.land/pkg/keyscli/addpkg.go)
