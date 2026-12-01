# ml/ (future work)

Offline experiments only. `ml/requirements-ml.txt` holds the heavy packages (torch, rembg, onnxruntime...).
They are NOT used by the deployed API. Idea: run `rembg` here to remove backgrounds from a demo wardrobe,
then upload the cleaned photos through the app or the API.
The empty `spike/` scripts are placeholders.

## remove_bg.py (works)

`python ml/remove_bg.py photos_in photos_out` removes the background of every photo on your own laptop
(needs 64-bit Python and `pip install "rembg[cpu]" pillow`). It does not run on the free server: the model needs about
540 MB of RAM.
