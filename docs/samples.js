// Public demonstration only. These deterministic salts must never be used for an actual secret.
export const voter='g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr'
export const samples = [
  {name:'ballot-A.json', choice:'no', salt:'71de9b95c62897fb824e326e456abc19772982397c456e91c8e9d3e46030d650'},
  {name:'ballot-B.json', choice:'yes', salt:'f6345a23e4fbc7eb97aafb118f2cb2975359f607fc69570a737aeddb287dbc02'}
]

// Signed gnodev run from examples/gnodev. These openings are public test values.
export const proofs = [
  "rc1|dev|1|g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr|1|6076f531d1a0a7dbb55f140a8fb40aa76e4801ce01b41003ce082e49129890de|false|voting|25",
  "rc1|dev|1|g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr|2|3ece67562e5f1cb4846c07eb2a031ca6e9168ce5e61213af860cafba8eb64870|false|voting|27",
  "rc1|dev|1|g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr|2|3ece67562e5f1cb4846c07eb2a031ca6e9168ce5e61213af860cafba8eb64870|true|reveal|85"
]
export const archived = [
  {
    "format": "revealcheck/v1",
    "chain": "dev",
    "realm": "gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1",
    "poll": 1,
    "voter": "g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr",
    "choice": "no",
    "salt": "71de9b95c62897fb824e326e456abc19772982397c456e91c8e9d3e46030d650",
    "hash": "6076f531d1a0a7dbb55f140a8fb40aa76e4801ce01b41003ce082e49129890de"
  },
  {
    "format": "revealcheck/v1",
    "chain": "dev",
    "realm": "gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1",
    "poll": 1,
    "voter": "g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr",
    "choice": "yes",
    "salt": "f6345a23e4fbc7eb97aafb118f2cb2975359f607fc69570a737aeddb287dbc02",
    "hash": "3ece67562e5f1cb4846c07eb2a031ca6e9168ce5e61213af860cafba8eb64870"
  }
]
