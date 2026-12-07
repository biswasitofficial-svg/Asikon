"""Compact GRU DKT and causal distance-decayed attention baseline."""
import torch
from torch import nn

from src.common import ROOT, SEED


class Tracer(nn.Module):
    def __init__(self, concepts, attention):
        super().__init__()
        width = 32
        self.concept = nn.Linear(concepts, width, bias=False)
        self.response = nn.Embedding(2, width)
        self.attention = attention
        self.history = nn.GRU(width, width, batch_first=True)
        self.query = nn.Linear(width, width)
        self.key = nn.Linear(width, width)
        self.decay = nn.Parameter(torch.tensor(0.0))
        self.score = nn.Linear(2 * width, 1)

    def forward(self, concepts, targets):
        current = self.concept(concepts)
        responses = current + self.response(targets.long())
        start = torch.zeros_like(current[:1])
        past = torch.cat((start, responses[:-1]))
        if self.attention:
            steps = torch.arange(len(current))
            distance = steps[:, None] - steps[None, :]
            logits = self.query(current) @ self.key(past).T / current.shape[-1] ** 0.5
            logits = logits - torch.nn.functional.softplus(self.decay) * distance.clamp(min=0)
            history = logits.masked_fill(distance < 0, float("-inf")).softmax(dim=-1) @ past
        else:
            history = self.history(past.unsqueeze(0))[0].squeeze(0)
        return self.score(torch.cat((current, history), dim=-1)).squeeze(-1)


def fit_neural(training, test, fold, name):
    torch.manual_seed(SEED + fold)
    torch.set_num_threads(1)
    vocabulary = {kc: i + 1 for i, kc in enumerate(sorted(
        {kc for _, events in training for _, concepts, _ in events for kc in concepts}
    ))}

    def encode(dialogues):
        for _, events in dialogues:
            concepts = torch.zeros(len(events), len(vocabulary) + 1)
            y = torch.tensor([target for _, _, target in events], dtype=torch.float32)
            for row, (_, items, _) in enumerate(events):
                for kc in items:
                    concepts[row, vocabulary.get(kc, 0)] = 1
                concepts[row] /= concepts[row].sum()
            yield concepts, y

    model = Tracer(len(vocabulary) + 1, attention=name == "AKT-style")
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.003, weight_decay=0.01)
    loss = nn.BCEWithLogitsLoss()
    encoded = list(encode(training))
    for _ in range(15):
        for batch in torch.randperm(len(encoded)).split(16):
            optimizer.zero_grad()
            scores, ys = zip(*( (model(*encoded[i]), encoded[i][1]) for i in batch.tolist() ))
            loss(torch.cat(scores), torch.cat(ys)).backward()
            optimizer.step()
    torch.save({"model": model.state_dict(), "concepts": vocabulary, "seed": SEED + fold},
               ROOT / f"models/{name}_fold_{fold}.pt")
    with torch.inference_mode():
        return torch.cat([model(x, y).sigmoid() for x, y in encode(test)]).numpy()
