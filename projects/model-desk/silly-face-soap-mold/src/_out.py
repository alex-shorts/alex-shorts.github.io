"""Resolve the project output root (folder that holds stl/, renders/, …)."""
import os
_ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("SOAP_MOLD_OUT", os.path.dirname(_ROOT))

def ensure_dirs():
    for sub in ("stl", "stl/print", "3mf", "plates", "renders"):
        os.makedirs(os.path.join(OUT, sub), exist_ok=True)
    return OUT
