import os
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn
from sqlalchemy.orm import Session


def main() -> None:
    with TemporaryDirectory(prefix="aurora-e2e-") as directory:
        os.environ["AURORA_DATABASE_URL"] = f"sqlite:///{Path(directory) / 'enterprise.db'}"
        from aurora.db import engine
        from aurora.models import Base
        from aurora.seed import seed

        Base.metadata.create_all(engine)
        with Session(engine) as session:
            seed(session)
        try:
            uvicorn.run("aurora.api:app", host="127.0.0.1", port=8000)
        finally:
            engine.dispose()


if __name__ == "__main__":
    main()
