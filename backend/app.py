from flask import Flask, jsonify
from flask_cors import CORS

from db import SessionLocal, init_db
from routes import api


def create_app() -> Flask:
    app = Flask(__name__)
    CORS(app)

    init_db()
    app.register_blueprint(api)

    @app.route("/", methods=["GET"])
    def healthcheck():
        return jsonify({"message": "Smart Lab Asset Tracking backend is running"})

    @app.teardown_appcontext
    def remove_session(exception=None):
        SessionLocal.remove()

    return app


app = create_app()


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
