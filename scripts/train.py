"""Fine-tune Qwen on JSON selections, and save an adapter and merged weights."""
import argparse
import gc
import json
from pathlib import Path

import torch
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
from torch.utils.data import Dataset
from transformers import (
    AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig, Trainer, TrainingArguments,
)

BASE = "Qwen/Qwen2.5-0.5B-Instruct"


class SelectionDataset(Dataset):
    def __init__(self, path, tokenizer):
        self.items = []
        for line in path.read_text(encoding="utf-8").splitlines():
            row = json.loads(line)
            user = {"role": "user", "content": row["prompt"]}
            assistant = {"role": "assistant", "content": row["answer"]}
            prefix = tokenizer.apply_chat_template([user], tokenize=True, add_generation_prompt=True)
            full = tokenizer.apply_chat_template([user, assistant], tokenize=True, add_generation_prompt=False)
            if len(full) > 4096 or full[:len(prefix)] != prefix:
                raise ValueError("Check training prompt length and tokenizer chat template.")
            self.items.append({"input_ids": full, "labels": [-100] * len(prefix) + full[len(prefix):]})
        if not self.items:
            raise ValueError("Training dataset is empty")

    def __len__(self):
        return len(self.items)

    def __getitem__(self, index):
        return self.items[index]


def run(args):
    use_cuda = torch.cuda.is_available()
    if not use_cuda and not args.cpu:
        raise SystemExit("Enable a CUDA runtime in Colab, or use --cpu for a slower LoRA run.")
    tokenizer = AutoTokenizer.from_pretrained(args.base)
    dataset = SelectionDataset(args.data, tokenizer)
    if use_cuda and not args.cpu:
        quantization = BitsAndBytesConfig(
            load_in_4bit=True, bnb_4bit_quant_type="nf4",
            bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.float16,
        )
        model = AutoModelForCausalLM.from_pretrained(
            args.base, torch_dtype=torch.float16, quantization_config=quantization, device_map={"": 0},
        )
        model = prepare_model_for_kbit_training(model, use_gradient_checkpointing=False)
    else:
        model = AutoModelForCausalLM.from_pretrained(args.base, torch_dtype=torch.float32)
    model.config.use_cache = False
    model = get_peft_model(
        model, LoraConfig(r=8, lora_alpha=16, target_modules=["q_proj", "v_proj"], task_type="CAUSAL_LM"),
    )

    def collate(items):
        ids = [torch.tensor(item["input_ids"]) for item in items]
        labels = [torch.tensor(item["labels"]) for item in items]
        return {
            "input_ids": torch.nn.utils.rnn.pad_sequence(ids, batch_first=True, padding_value=tokenizer.pad_token_id),
            "attention_mask": torch.nn.utils.rnn.pad_sequence([torch.ones_like(row) for row in ids], batch_first=True),
            "labels": torch.nn.utils.rnn.pad_sequence(labels, batch_first=True, padding_value=-100),
        }

    trainer = Trainer(
        model=model, train_dataset=dataset, data_collator=collate,
        args=TrainingArguments(
            output_dir=str(args.output / "trainer"), per_device_train_batch_size=1,
            gradient_accumulation_steps=4, num_train_epochs=args.epochs, learning_rate=2e-4,
            logging_steps=1, save_strategy="no", report_to="none", use_cpu=args.cpu, seed=42,
        ),
    )
    trainer.train()
    model.peft_config["default"].base_model_name_or_path = BASE
    model.save_pretrained(args.output / "adapter")
    tokenizer.save_pretrained(args.output / "adapter")
    (args.output / "training-log.json").write_text(json.dumps(trainer.state.log_history, indent=2), encoding="utf-8")
    if not args.merge:
        return

    del trainer, model
    gc.collect()
    if use_cuda:
        torch.cuda.empty_cache()
    from peft import PeftModel

    full = AutoModelForCausalLM.from_pretrained(args.base, torch_dtype=torch.float32)
    merged = PeftModel.from_pretrained(full, args.output / "adapter").merge_and_unload()
    merged.config.use_cache = True
    merged.save_pretrained(args.output / "merged")
    tokenizer.save_pretrained(args.output / "merged")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", type=Path, default=Path("model-output/train.jsonl"))
    parser.add_argument("--output", type=Path, default=Path("model-output"))
    parser.add_argument("--epochs", type=int, default=2)
    parser.add_argument("--base", default=BASE, help="Model ID or the path to a local snapshot of that base model")
    parser.add_argument("--cpu", action="store_true")
    parser.add_argument("--merge", action="store_true")
    run(parser.parse_args())
