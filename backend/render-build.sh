#!/usr/bin/env bash
set -o errexit

npm install
npx prisma generate
npx prisma migrate deploy --config=./prisma.config.ts --schema=./prisma/schema.prisma
npx tsc
