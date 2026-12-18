"""NeuMF-style scoring over synthetic genre/director personas using PyTorch."""
from __future__ import annotations

import json
from typing import Dict, List, Optional, Tuple

import numpy as np

from app.data.movie_repository import get_dataframe
from app.ml import artifacts as artifact_store

_TORCH_AVAILABLE = None
_NCF_MODEL = None
_NCF_META: Optional[dict] = None


def _torch_available() -> bool:
  global _TORCH_AVAILABLE
  if _TORCH_AVAILABLE is None:
    try:
      import torch  # noqa: F401
      _TORCH_AVAILABLE = True
    except Exception:
      _TORCH_AVAILABLE = False
  return _TORCH_AVAILABLE


def _artifact_paths():
  d = artifact_store.get_artifact_dir()
  return d / "ncf_model.pt", d / "ncf_meta.json"


class NeuMFModule:
  """GMF + MLP fusion — He et al. NCF architecture (simplified)."""

  def __init__(self, n_users: int, n_items: int, embed_dim: int = 32, mlp_hidden: Tuple[int, ...] = (64, 32)):
    import torch.nn as nn

    class _NeuMF(nn.Module):
      def __init__(self):
        super().__init__()
        self.user_embed = nn.Embedding(n_users, embed_dim)
        self.item_embed = nn.Embedding(n_items, embed_dim)
        layers: list = []
        in_dim = embed_dim * 2
        for hidden in mlp_hidden:
          layers.extend([nn.Linear(in_dim, hidden), nn.ReLU(), nn.Dropout(0.1)])
          in_dim = hidden
        layers.append(nn.Linear(in_dim, 1))
        self.mlp = nn.Sequential(*layers)

      def forward(self, user_ids, item_ids):
        import torch

        u = self.user_embed(user_ids)
        i = self.item_embed(item_ids)
        gmf = u * i
        return self.mlp(torch.cat([gmf, u + i], dim=-1)).squeeze(-1)

    self._net = _NeuMF()

  def parameters(self):
    return self._net.parameters()

  def train(self, mode=True):
    self._net.train(mode)
    return self

  def eval(self):
    self._net.eval()
    return self

  def state_dict(self):
    return self._net.state_dict()

  def load_state_dict(self, state):
    self._net.load_state_dict(state)

  def __call__(self, user_ids, item_ids):
    return self._net(user_ids, item_ids)


def train_ncf(
  epochs: int = 12,
  batch_size: int = 256,
  lr: float = 1e-3,
  embed_dim: int = 32,
) -> dict:
  global _NCF_MODEL, _NCF_META
  if not _torch_available():
    _NCF_MODEL = None
    _NCF_META = None
    return {"trained": False, "reason": "PyTorch not installed"}

  import torch
  import torch.nn as nn
  from torch.utils.data import DataLoader, TensorDataset

  from app.ml.interaction_data import build_implicit_interactions

  user_ids, item_ids, labels, user_keys, titles = build_implicit_interactions()
  if len(labels) < 50:
    _NCF_MODEL = None
    _NCF_META = None
    return {"trained": False, "reason": "insufficient interactions"}

  n_users = len(user_keys)
  n_items = len(titles)

  torch.manual_seed(42)
  np.random.seed(42)
  model = NeuMFModule(n_users, n_items, embed_dim=embed_dim)
  optimizer = torch.optim.Adam(model.parameters(), lr=lr, weight_decay=1e-5)
  criterion = nn.BCEWithLogitsLoss()

  dataset = TensorDataset(
    torch.tensor(user_ids, dtype=torch.long),
    torch.tensor(item_ids, dtype=torch.long),
    torch.tensor(labels, dtype=torch.float32),
  )
  generator = torch.Generator().manual_seed(42)
  loader = DataLoader(dataset, batch_size=batch_size, shuffle=True, generator=generator)

  model.train()
  losses = []
  for _ in range(epochs):
    epoch_loss = 0.0
    for batch_u, batch_i, batch_y in loader:
      optimizer.zero_grad()
      logits = model(batch_u, batch_i)
      loss = criterion(logits, batch_y)
      loss.backward()
      optimizer.step()
      epoch_loss += float(loss.item())
    losses.append(round(epoch_loss / max(len(loader), 1), 4))

  artifact_store.get_artifact_dir().mkdir(parents=True, exist_ok=True)
  model_path, meta_path = _artifact_paths()
  torch.save(model.state_dict(), model_path)

  meta = {
    "n_users": n_users,
    "n_items": n_items,
    "embed_dim": embed_dim,
    "user_keys": user_keys,
    "titles": titles,
    "epochs": epochs,
    "final_loss": losses[-1] if losses else None,
    "loss_curve": losses,
    "interactions": int(len(labels)),
  }
  meta_path.write_text(json.dumps(meta), encoding="utf-8")
  model.eval()
  _NCF_MODEL = model
  _NCF_META = meta
  return {"trained": True, **meta}


def _load_ncf():
  global _NCF_MODEL, _NCF_META
  if _NCF_MODEL is not None:
    return _NCF_MODEL, _NCF_META

  if not _torch_available():
    return None, None

  model_path, meta_path = _artifact_paths()
  if not model_path.exists() or not meta_path.exists():
    return None, None

  if artifact_store.artifacts_available():
    manifest = artifact_store.load_manifest()
    neural_metadata = manifest.get("neural_cf") or {}
    if neural_metadata.get("trained") is False:
      return None, None

  import torch

  meta = json.loads(meta_path.read_text(encoding="utf-8"))
  model = NeuMFModule(meta["n_users"], meta["n_items"], embed_dim=meta["embed_dim"])
  state = torch.load(model_path, map_location="cpu")
  model.load_state_dict(state)
  model.eval()
  _NCF_MODEL = model
  _NCF_META = meta
  return model, meta


class NeuralCFRecommender:
  """Score movies from explicitly matched synthetic genre/director personas."""

  def __init__(self):
    self._model = None
    self._meta = None

  def _ensure_loaded(self):
    if self._model is None:
      self._model, self._meta = _load_ncf()

  @property
  def available(self) -> bool:
    self._ensure_loaded()
    return self._model is not None

  def _persona_indices_for_query(self, query: str, requirements: Optional[dict] = None) -> List[int]:
    self._ensure_loaded()
    if not self._meta:
      return []
    q = query.casefold()
    requirements = requirements or {}
    requested_genres = {str(g).casefold().strip() for g in requirements.get("genres", [])}
    requested_directors = {str(d).casefold().strip() for d in requirements.get("directors", [])}
    indices = []
    for idx, key in enumerate(self._meta["user_keys"]):
      persona_type, persona = key.split(":", 1)
      persona = persona.casefold().strip()
      if persona_type == "genre" and (persona in requested_genres or persona in q):
        indices.append(idx)
      elif persona_type == "director" and (
        persona in q or any(persona in director or director in persona for director in requested_directors)
      ):
        indices.append(idx)
    return indices[:8]

  def _recommend_for_personas(
    self,
    persona_ids: List[int],
    top_n: int,
    excluded_titles: Optional[set[str]] = None,
  ) -> Dict[str, float]:
    self._ensure_loaded()
    if not self._model or not self._meta:
      return {}
    if not persona_ids:
      return {}

    import torch

    titles = self._meta["titles"]
    n_items = len(titles)
    item_tensor = torch.arange(n_items, dtype=torch.long)
    scores_acc = np.zeros(n_items, dtype=np.float64)

    with torch.no_grad():
      for uid in persona_ids:
        user_tensor = torch.full((n_items,), uid, dtype=torch.long)
        logits = self._model(user_tensor, item_tensor)
        probs = torch.sigmoid(logits).numpy()
        scores_acc += probs

    scores_acc /= max(len(persona_ids), 1)
    excluded = excluded_titles or set()
    ranked = np.argsort(scores_acc)[::-1]
    results = {}
    for idx in ranked:
      title = titles[idx]
      if title in excluded or scores_acc[idx] <= 0:
        continue
      results[title] = float(scores_acc[idx])
      if len(results) >= top_n:
        break
    return results

  def recommend_from_query(
    self,
    query: str,
    top_n: int = 30,
    requirements: Optional[dict] = None,
  ) -> Dict[str, float]:
    persona_ids = self._persona_indices_for_query(query, requirements)
    return self._recommend_for_personas(persona_ids, top_n)

  def recommend_from_seed_titles(self, seed_titles: Tuple[str, ...], top_n: int = 30) -> Dict[str, float]:
    if not seed_titles:
      return {}
    self._ensure_loaded()
    if not self._meta:
      return {}


    persona_lookup = {}
    for idx, key in enumerate(self._meta["user_keys"]):
      persona_type, persona = key.split(":", 1)
      persona_lookup[(persona_type, persona.casefold().strip())] = idx

    df = get_dataframe()
    seed_rows = df[df["Title"].isin(seed_titles)]
    persona_ids = set()
    for _, row in seed_rows.iterrows():
      for genre in str(row.get("Genre", "")).split(","):
        idx = persona_lookup.get(("genre", genre.casefold().strip()))
        if idx is not None:
          persona_ids.add(idx)
      director = str(row.get("Director", "")).casefold().strip()
      idx = persona_lookup.get(("director", director))
      if idx is not None:
        persona_ids.add(idx)

    return self._recommend_for_personas(
      sorted(persona_ids), top_n, excluded_titles=set(seed_titles)
    )
