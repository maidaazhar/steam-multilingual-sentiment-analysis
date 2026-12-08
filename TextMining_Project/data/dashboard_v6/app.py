"""
app.py: Made in France, Judged by the World, Steam Multilingual Sentiment Analytics (player HUD, v6).

Run from the project's data folder:
    python dashboard_v6/app.py

It reads the project files in the data folder (steam_clean.csv, cleaning_log.csv, true_sentiment.csv,
model_results.csv and the 12 models in models/), computes everything in ml_engine.py,
writes ui/data.js, and opens ui/index.html in a desktop window. Live predictions go to Python
through the Qt web channel, so the trained models answer directly. No internet is used.
Only the presentation layer changed from v3/v4: ml_engine.py, the data and the models are the same.
"""
import os
import sys
import json

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ml_engine  # noqa: E402

UI = os.path.join(HERE, "ui")


def ensure_plotly():
    """The charts use plotly.min.js from the data folder; create it once if it is missing."""
    target = os.path.join(ml_engine.DATA_DIR, "plotly.min.js")
    if not os.path.exists(target):
        from plotly.offline import get_plotlyjs
        with open(target, "w", encoding="utf-8") as f:
            f.write(get_plotlyjs())


def write_data(engine):
    data = engine.summary()
    with open(os.path.join(UI, "data.js"), "w", encoding="utf-8") as f:
        f.write("window.DATA = ")
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";")


def main():
    from PyQt5.QtCore import Qt, QUrl, QObject, QRect, pyqtSlot, QCoreApplication, QStandardPaths
    from PyQt5.QtGui import QColor
    from PyQt5.QtWidgets import QApplication, QFileDialog
    from PyQt5.QtWebChannel import QWebChannel
    from PyQt5.QtWebEngineWidgets import QWebEngineView, QWebEngineSettings

    print("Loading data and models...")
    engine = ml_engine.Engine()
    write_data(engine)
    ensure_plotly()

    QCoreApplication.setAttribute(Qt.AA_EnableHighDpiScaling, True)
    QCoreApplication.setAttribute(Qt.AA_UseHighDpiPixmaps, True)
    app = QApplication(sys.argv)
    view = QWebEngineView()

    class Bridge(QObject):
        """Functions the page can call. Each takes and returns plain text (JSON)."""

        @pyqtSlot(str, str, result=str)
        def predict(self, text, code):
            try:
                return json.dumps(engine.predict(text, ml_engine.lang_from_code(code)))
            except Exception as err:          # show the problem on screen instead of crashing
                return json.dumps({"ok": False, "message": f"Prediction failed: {err}"})

        @pyqtSlot(int, result=str)
        def inspect(self, review_id):
            try:
                return json.dumps(engine.inspect(review_id))
            except Exception as err:
                return json.dumps({"ok": False, "tokens": [], "message": str(err)})

        @pyqtSlot(str)
        def setBackground(self, colour):
            """Window colour behind the page, so a resize never flashes the other theme."""
            view.page().setBackgroundColor(QColor(colour))

        @pyqtSlot(str, float, float, float, float, result=str)
        def exportPng(self, name, x, y, w, h):
            """Save one dashboard card as a PNG, entirely on this computer."""
            z = view.zoomFactor()
            rect = QRect(int(x * z), int(y * z), int(w * z), int(h * z))
            pix = view.grab(rect)
            img = pix.toImage()
            if pix.isNull() or len({img.pixel(img.width() * i // 4, img.height() * j // 4) for i in range(1, 4) for j in range(1, 4)}) <= 1:
                scr = view.screen() if hasattr(view, "screen") else app.primaryScreen()
                pix = scr.grabWindow(view.winId(), rect.x(), rect.y(), rect.width(), rect.height())
            folder = QStandardPaths.writableLocation(QStandardPaths.PicturesLocation) or os.path.expanduser("~")
            path, _ = QFileDialog.getSaveFileName(view, "Export PNG", os.path.join(folder, name + ".png"), "PNG image (*.png)")
            if not path:
                return ""
            if not path.lower().endswith(".png"):
                path += ".png"
            return path if pix.save(path, "PNG") else ""

    view.setWindowTitle("Made in France, Judged by the World · Steam Multilingual Sentiment Analytics")
    view.setMinimumSize(760, 460)
    view.setContextMenuPolicy(Qt.NoContextMenu)
    settings = view.settings()
    settings.setAttribute(QWebEngineSettings.LocalContentCanAccessFileUrls, True)
    settings.setAttribute(QWebEngineSettings.LocalStorageEnabled, True)     # remembers the light/dark choice

    bridge = Bridge()
    channel = QWebChannel()
    channel.registerObject("bridge", bridge)
    view.page().setWebChannel(channel)
    view.load(QUrl.fromLocalFile(os.path.join(UI, "index.html")))
    view.showMaximized()
    sys.exit(app.exec_())


if __name__ == "__main__":
    main()

