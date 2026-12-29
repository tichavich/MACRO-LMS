#!/bin/bash
set -eu
npm run verify
bash tests/restore.sh
