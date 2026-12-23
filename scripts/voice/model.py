#!/usr/bin/env python3
"""Makes the file Nobi hears with: nobi-ears-1.bin.

    python3 scripts/voice/model.py DIR OUT

DIR holds OpenAI's Whisper "base" (MIT) as k2-fsa/sherpa-onnx exports it to ONNX,
with 8-bit weights: base-encoder.int8.onnx, base-decoder.int8.onnx and
base-tokens.txt from sherpa-onnx-whisper-base.tar.bz2 (a release asset of
github.com/k2-fsa/sherpa-onnx, tag asr-models). Nothing is trained or changed in
what it knows; the file is put together so that a small download does:

* the word table, four fifths of the decoder, goes from 32-bit floats to 8 bits
  a number with one scale a row, and out of the decoder: Nobi looks the words up
  and scores them itself (ears/src/lib.rs);
* what only a transcript needs (its caches handed back) is left out;
* one file, one checksum: a header, the two networks, the table, the words.

The same input gives the same bytes. The app downloads the result only when the
user asks for voice commands, and checks its SHA-256 (src-tauri/src/voice.rs).
Needs: onnx, numpy.
"""

import base64
import hashlib
import json
import struct
import sys
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

MAGIC = b"NOBIEAR1"
EMBEDDING = "textDecoder.token_embedding.weight"


def decoder(path: Path) -> tuple[bytes, np.ndarray]:
    """The decoder without its word table: vectors in, vectors out."""
    model = onnx.load(str(path))
    graph = model.graph
    table = next(numpy_helper.to_array(t) for t in graph.initializer if t.name == EMBEDDING)
    made_by = {out: node for node in graph.node for out in node.output}
    lookup = next(n for n in graph.node if n.op_type == "Gather" and n.input[0] == EMBEDDING)
    # logits = Cast(Transpose(MatMul(table, Transpose(x)))): x is what we want.
    node = made_by["logits"]
    while node.op_type != "MatMul":
        node = made_by[node.input[0]]
    last = made_by[node.input[1]].input[0]

    vectors = helper.make_tensor_value_info("vectors", TensorProto.FLOAT, ["phrases", "words", table.shape[1]])
    hidden = helper.make_tensor_value_info("hidden", TensorProto.FLOAT, ["phrases", "words", table.shape[1]])
    for n in graph.node:
        n.input[:] = ["vectors" if i == lookup.output[0] else i for i in n.input]
        n.output[:] = ["hidden" if o == last else o for o in n.output]
        n.input[:] = ["hidden" if i == last else i for i in n.input]

    # Only what "hidden" is made of stays.
    made_by = {out: n for n in graph.node for out in n.output}
    kept, wanted, seen = set(), ["hidden"], set()
    while wanted:
        name = wanted.pop()
        if name in seen:
            continue
        seen.add(name)
        if name in made_by:
            kept.add(id(made_by[name]))
            wanted.extend(made_by[name].input)
    nodes = [n for n in graph.node if id(n) in kept]
    initializers = [t for t in graph.initializer if t.name in seen]
    inputs = [i for i in graph.input if i.name in seen] + [vectors]
    # Many phrases are gone through at once, over the one sound; and the memory of
    # what has been said is as long as a phrase, not as a whole transcript.
    names = {"tokens": ["phrases", "words"], "in_n_layer_self": [None, "phrases", "words"], "n_layer_cross": [None, 1]}
    for i in inputs:
        dims = next((d for start, d in names.items() if i.name.startswith(start)), [])
        for dim, name in zip(i.type.tensor_type.shape.dim, dims):
            if isinstance(name, str):
                dim.dim_param = name
            elif name:
                dim.dim_value = name
    slim = helper.make_graph(nodes, "words", inputs, [hidden], initializers)
    out = helper.make_model(slim, opset_imports=list(model.opset_import), producer_name="nobi")
    out.ir_version = model.ir_version
    onnx.checker.check_model(out)
    return out.SerializeToString(deterministic=True), table


def eight_bits(table: np.ndarray) -> tuple[bytes, bytes]:
    """The word table, a signed byte a number; row r is bytes[r] * scale[r]."""
    scale = np.abs(table).max(axis=1) / 127.0
    scale[scale == 0] = 1.0
    small = np.clip(np.rint(table / scale[:, None]), -127, 127).astype(np.int8)
    return small.tobytes(), scale.astype("<f4").tobytes()


def words(path: Path) -> bytes:
    """Every word piece, in the order of its number: its length, then its bytes."""
    pieces = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        piece, number = line.split()
        pieces[int(number)] = base64.b64decode(piece)
    out = bytearray()
    for number in range(len(pieces)):
        piece = pieces[number]
        assert len(piece) < 256, number
        out += bytes([len(piece)]) + piece
    return bytes(out)


def main() -> None:
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    network, table = decoder(source / "base-decoder.int8.onnx")
    rows, scales = eight_bits(table)
    parts = {
        "encoder": (source / "base-encoder.int8.onnx").read_bytes(),
        "decoder": network,
        "rows": rows,
        "scales": scales,
        "words": words(source / "base-tokens.txt"),
    }
    at, places = 0, {}
    for name, data in parts.items():
        at = (at + 63) // 64 * 64
        places[name] = [at, len(data)]
        at += len(data)
    head = json.dumps({"width": int(table.shape[1]), "parts": places}, separators=(",", ":")).encode()
    start = (len(MAGIC) + 4 + len(head) + 63) // 64 * 64
    out = bytearray(start + at)
    out[: len(MAGIC)] = MAGIC
    out[len(MAGIC) : len(MAGIC) + 4] = struct.pack("<I", len(head))
    out[len(MAGIC) + 4 : len(MAGIC) + 4 + len(head)] = head
    for name, data in parts.items():
        begin = start + places[name][0]
        out[begin : begin + len(data)] = data
    target.write_bytes(out)
    print(f"{target}: {len(out)} bytes, sha256 {hashlib.sha256(out).hexdigest()}")
    print(", ".join(f"{name} {size / 1e6:.1f} MB" for name, (_, size) in places.items()))


if __name__ == "__main__":
    main()
