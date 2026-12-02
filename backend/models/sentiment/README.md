# Custom ONNX sentiment model assets

Place the exported three-class model and its matching Hugging Face tokenizer here:

```text
models/sentiment/
  model.onnx
  tokenizer.json
```

The classifier must output three logits in this order: `Negative`, `Neutral`,
`Positive`. If its input tensor names differ from common BERT/XLM-R names, set
`ONNX_INPUT_IDS_NAME`, `ONNX_ATTENTION_MASK_NAME`, and `ONNX_TOKEN_TYPE_IDS_NAME`.
