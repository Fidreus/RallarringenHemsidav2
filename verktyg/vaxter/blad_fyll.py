import numpy as np
def fyll(rgb, a):
    """Sprid kantens färg ut i det genomskinliga så att mipnivåerna inte får mörka kanter."""
    lag = [(rgb * a[..., None], a)]
    while min(lag[-1][1].shape) > 2:
        c, w = lag[-1]; h, b = w.shape; c = c[:h // 2 * 2, :b // 2 * 2]; w = w[:h // 2 * 2, :b // 2 * 2]
        lag.append((c.reshape(h // 2, 2, b // 2, 2, -1).sum((1, 3)), w.reshape(h // 2, 2, b // 2, 2).sum((1, 3))))
    under = lag[-1][0] / np.maximum(lag[-1][1], 1e-6)[..., None]
    for c, w in lag[-2::-1]:
        upp = under.repeat(2, 0).repeat(2, 1); upp = np.pad(upp, ((0, max(0, w.shape[0] - upp.shape[0])), (0, max(0, w.shape[1] - upp.shape[1])), (0, 0)), 'edge')[:w.shape[0], :w.shape[1]]
        k = np.clip(w, 0, 1)[..., None]; under = np.where(w[..., None] > 1e-4, c / np.maximum(w, 1e-4)[..., None] * k + upp * (1 - k), upp)
    return under
