#!/usr/bin/env bash
set -o errexit

npm install
npx prisma generate
npx prisma migrate deploy --schema=./prisma/schema.prisma --url="$DIRECT_URL"
npx tsc
