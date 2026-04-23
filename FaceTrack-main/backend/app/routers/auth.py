from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from ..database import get_db
from .. import models, schemas
from .. import auth as auth_utils

router = APIRouter()


@router.post("/login", response_model=schemas.Token)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    user = auth_utils.authenticate_user(db, form_data.username, form_data.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token = auth_utils.create_access_token(data={"sub": user.username})
    return {"access_token": access_token, "token_type": "bearer"}


@router.post(
    "/register/first-admin",
    response_model=schemas.UserOut,
    status_code=201,
    summary="Bootstrap: create the first admin (only when no users exist)",
)
async def register_first_admin(
    user_in: schemas.UserCreate,
    db: Session = Depends(get_db),
):
    if db.query(models.User).count() > 0:
        raise HTTPException(
            status_code=403,
            detail="Users already exist. Use /register with admin credentials.",
        )
    user = models.User(
        username=user_in.username,
        email=user_in.email,
        hashed_password=auth_utils.get_password_hash(user_in.password),
        role=models.UserRole.admin,
        is_active=1,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/register", response_model=schemas.UserOut, status_code=201)
async def register_user(
    user_in: schemas.UserCreate,
    db: Session = Depends(get_db),
    current_user=Depends(auth_utils.require_admin),
):
    if db.query(models.User).filter(models.User.username == user_in.username).first():
        raise HTTPException(status_code=400, detail="Username already registered")
    if db.query(models.User).filter(models.User.email == user_in.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    user = models.User(
        username=user_in.username,
        email=user_in.email,
        hashed_password=auth_utils.get_password_hash(user_in.password),
        role=user_in.role,
        is_active=1,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.get("/me", response_model=schemas.UserOut)
async def get_me(current_user=Depends(auth_utils.get_current_active_user)):
    return current_user


@router.get("/users", response_model=list[schemas.UserOut])
async def list_users(
    db: Session = Depends(get_db),
    current_user=Depends(auth_utils.require_admin),
):
    return db.query(models.User).all()
