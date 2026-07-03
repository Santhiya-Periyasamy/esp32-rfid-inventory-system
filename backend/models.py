from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from db import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    name = Column(String(120), nullable=False)
    rfid_uid = Column(String(120), unique=True, nullable=False)

    transactions = relationship("Transaction", back_populates="user")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "rfid_uid": self.rfid_uid,
        }


class Item(Base):
    __tablename__ = "items"

    id = Column(Integer, primary_key=True)
    name = Column(String(120), nullable=False)
    rfid_uid = Column(String(120), unique=True, nullable=False)
    status = Column(String(10), nullable=False, default="IN")

    __table_args__ = (
        CheckConstraint("status IN ('IN', 'OUT')", name="items_status_check"),
    )

    transactions = relationship("Transaction", back_populates="item")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "rfid_uid": self.rfid_uid,
            "status": self.status,
        }


class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    item_id = Column(Integer, ForeignKey("items.id"), nullable=False)
    borrow_time = Column(DateTime, nullable=False)
    return_time = Column(DateTime, nullable=True)
    status = Column(String(20), nullable=False, default="BORROWED")

    __table_args__ = (
        CheckConstraint(
            "status IN ('BORROWED', 'RETURNED')",
            name="transactions_status_check",
        ),
    )

    user = relationship("User", back_populates="transactions")
    item = relationship("Item", back_populates="transactions")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "item_id": self.item_id,
            "borrow_time": self.borrow_time.isoformat(sep=" ", timespec="seconds"),
            "return_time": (
                self.return_time.isoformat(sep=" ", timespec="seconds")
                if self.return_time
                else None
            ),
            "status": self.status,
        }
