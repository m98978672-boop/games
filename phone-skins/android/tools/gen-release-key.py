#!/usr/bin/env python3
"""Генератор постоянного ключа подписи Phone Skins (PKCS12).

Зачем: автообновление через переустановку APK работает только если
у всех версий ОДИН И ТОТ Ж ключ подписи. Debug-ключ на CI-раннерах
новый каждый раз — с ним Android отклоняет обнову поверх старой
версии. Поэтому у проекта свой постоянный ключ:
phone-skins/android/release/phone-skins.keystore
(alias/password: phoneskins — личный сайдлоад-проект; для публикации
в Google Play ключ нужно заменить своим и хранить вне публичного репо).

Запуск (нужен python-пакет cryptography):
  pip install cryptography
  python3 phone-skins/android/tools/gen-release-key.py
Существующий ключ НЕ перезаписывается без --force.
"""
import datetime
import os
import sys

from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import BestAvailableEncryption, pkcs12
from cryptography.x509.oid import NameOID

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "release", "phone-skins.keystore")
PASSWORD = b"phoneskins"
ALIAS = b"phoneskins"


def main():
    if os.path.exists(OUT) and "--force" not in sys.argv:
        print("Ключ уже есть: " + OUT + " (перезапись — с --force)")
        return
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([
        x509.NameAttribute(NameOID.COMMON_NAME, "Phone Skins"),
        x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Games"),
        x509.NameAttribute(NameOID.COUNTRY_NAME, "NL"),
    ])
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(datetime.datetime(2025, 1, 1, tzinfo=datetime.timezone.utc))
        .not_valid_after(datetime.datetime(2125, 1, 1, tzinfo=datetime.timezone.utc))
        .sign(key, hashes.SHA256())
    )
    data = pkcs12.serialize_key_and_certificates(
        ALIAS, key, cert, None, BestAvailableEncryption(PASSWORD)
    )
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "wb") as f:
        f.write(data)
    print("Ключ записан: " + OUT + " (" + str(len(data)) + " байт, alias=phoneskins)")


if __name__ == "__main__":
    main()
