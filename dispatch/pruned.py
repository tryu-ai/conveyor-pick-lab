"""Bridge the public VisionPsy2-490M layer order to mlx-vlm 0.8.5.

Run in an isolated, single-threaded loader. The weight loader stays strict.
No parameters, indices in the module list or checkpoint files are modified.
"""

from importlib.metadata import version
from pathlib import Path
import json


def open_model(folder):
    from mlx_vlm import load
    import mlx_vlm.models.qwen3_5.language as language

    folder = Path(folder).resolve()
    cfg = json.loads((folder / "config.json").read_text())
    t = cfg["text_config"]
    order = t["layer_types"]
    stride = t["full_attention_interval"]
    full = "full_attention"
    linear = "linear_attention"
    assert version("mlx-vlm") == "0.8.5"
    assert cfg["model_type"] == "qwen3_5" and len(order) == t["num_hidden_layers"]
    assert set(order) == {linear, full} and stride >= 2

    def read():
        return load(
            str(folder), trust_remote_code=False, local_files_only=True, strict=True
        )

    if all((v == full) == ((i + 1) % stride == 0) for i, v in enumerate(order)):
        return read()

    layer = language.Qwen3_5DecoderLayer
    decoder = language.Qwen3_5Model
    old = layer.__init__
    init = decoder.__init__

    def select(self, args, layer_idx):
        # This release uses the constructor's layer_idx argument only to branch
        # between linear and full attention. Actual weights retain their original indices.
        assert (
            args.full_attention_interval == stride
            and len(order) == args.num_hidden_layers
        )
        old(self, args, layer_idx=stride - 1 if order[layer_idx] == full else 0)

    def setup(self, args):
        init(self, args)
        self.fa_idx = order.index(full)
        self.ssm_idx = order.index(linear)
        assert [linear if item.is_linear else full for item in self.layers] == order

    try:
        layer.__init__ = select
        decoder.__init__ = setup
        return read()
    finally:
        layer.__init__ = old
        decoder.__init__ = init
