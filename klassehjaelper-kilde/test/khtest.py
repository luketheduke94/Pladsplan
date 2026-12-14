# Fælles stier til testene (virker både lokalt og i GitHub Actions)
import os
HER = os.path.dirname(os.path.abspath(__file__))
KILDE = os.path.dirname(HER)
DIST = os.environ.get("KH_DIST") or os.path.join(KILDE, "dist", "klassehjaelper.html")
U = "file://" + DIST
PP_DIST = "file://" + os.path.join(os.path.dirname(KILDE), "dist", "pladsplanlaegger.html")
AXE_PATH = os.path.join(HER, "node_modules", "axe-core", "axe.min.js")
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
FIX = os.path.join(HER, "fixtures")
