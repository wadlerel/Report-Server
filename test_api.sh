#!/usr/bin/env bash
# =============================================================================
# Report Server — End-to-End API Test
# Run from WSL or Git Bash:  bash test_api.sh
# Requires: curl, python3
# =============================================================================

BASE="http://localhost:8000"
EMAIL="test@example.com"
PASSWORD="testpassword123"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

pass()    { echo -e "${GREEN}[PASS]${NC} $1"; }
fail()    { echo -e "${RED}[FAIL]${NC} $1"; exit 1; }
info()    { echo -e "${YELLOW}[INFO]${NC} $1"; }
section() { echo -e "\n── $1 ──────────────────────────────────────"; }

# Parse a JSON field using python3 (no jq required)
json_get() {
  python3 -c "import sys,json; print(json.loads(sys.argv[1]).get('$2',''))" "$1" 2>/dev/null
}
json_len() {
  python3 -c "import sys,json; print(len(json.loads(sys.argv[1])))" "$1" 2>/dev/null
}

# ── 1. Health check ───────────────────────────────────────────────────────────
section "1. Health"
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/health")
[ "$STATUS" = "200" ] && pass "GET /health → 200" || fail "GET /health → $STATUS"

# ── 2. Register ───────────────────────────────────────────────────────────────
section "2. Auth — Register"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")
HTTP=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | head -1)
if [ "$HTTP" = "201" ]; then
  pass "POST /auth/register → 201"
elif [ "$HTTP" = "400" ] && echo "$BODY" | grep -q "already registered"; then
  info "User already exists — continuing"
else
  fail "POST /auth/register → $HTTP: $BODY"
fi

# ── 3. Login ──────────────────────────────────────────────────────────────────
section "3. Auth — Login"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE/auth/login" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=$EMAIL&password=$PASSWORD")
HTTP=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | head -1)
[ "$HTTP" = "200" ] || fail "POST /auth/login → $HTTP: $BODY"
TOKEN=$(json_get "$BODY" "access_token")
[ -n "$TOKEN" ] && pass "Login OK — token received" || fail "No token in response: $BODY"
AUTH="Authorization: Bearer $TOKEN"

# ── 4. List reports ───────────────────────────────────────────────────────────
section "4. Reports — List"
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/reports" -H "$AUTH")
[ "$STATUS" = "200" ] && pass "GET /reports → 200" || fail "GET /reports → $STATUS"

# ── 5. Create report ──────────────────────────────────────────────────────────
section "5. Reports — Create"
# Use python3 to build the JSON payload safely (avoids shell escaping issues)
PAYLOAD=$(python3 -c "
import json
code = '''import pandas as pd
from pathlib import Path

Path('/output').mkdir(exist_ok=True)
df = pd.DataFrame({'col1': [1, 2, 3], 'col2': ['a', 'b', 'c']})
df.to_excel('/output/result.xlsx', index=False)
print('Report done')
'''
print(json.dumps({'name': 'Test Report', 'description': 'E2E test', 'current_code': code}))
")

RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE/reports" \
  -H "$AUTH" -H "Content-Type: application/json" \
  -d "$PAYLOAD")
HTTP=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | head -1)
[ "$HTTP" = "201" ] || fail "POST /reports → $HTTP: $BODY"
REPORT_ID=$(json_get "$BODY" "id")
pass "POST /reports → 201 (id=$REPORT_ID)"

# ── 6. Get report ─────────────────────────────────────────────────────────────
section "6. Reports — Get"
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/reports/$REPORT_ID" -H "$AUTH")
[ "$STATUS" = "200" ] && pass "GET /reports/$REPORT_ID → 200" || fail "GET /reports/$REPORT_ID → $STATUS"

# ── 7. List versions ──────────────────────────────────────────────────────────
section "7. Versions — List"
RESP=$(curl -s -w "\n%{http_code}" "$BASE/reports/$REPORT_ID/versions" -H "$AUTH")
HTTP=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | head -1)
[ "$HTTP" = "200" ] || fail "GET /reports/$REPORT_ID/versions → $HTTP"
COUNT=$(json_len "$BODY")
[ "$COUNT" -ge "1" ] && pass "Versions list → $COUNT version(s)" || fail "No versions found"

# ── 8. Trigger run ────────────────────────────────────────────────────────────
section "8. Runs — Trigger"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE/reports/$REPORT_ID/run" -H "$AUTH")
HTTP=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | head -1)
[ "$HTTP" = "202" ] || fail "POST /reports/$REPORT_ID/run → $HTTP: $BODY"
RUN_ID=$(json_get "$BODY" "id")
RUN_STATUS=$(json_get "$BODY" "status")
pass "POST /reports/$REPORT_ID/run → 202 (run_id=$RUN_ID, status=$RUN_STATUS)"

# ── 9. Poll run status ────────────────────────────────────────────────────────
section "9. Runs — Poll for completion"
info "Polling /runs/$RUN_ID (up to 60s)..."
for i in $(seq 1 30); do
  sleep 2
  RESP=$(curl -s "$BASE/runs/$RUN_ID" -H "$AUTH")
  RUN_STATUS=$(json_get "$RESP" "status")
  echo "  attempt $i — status: $RUN_STATUS"
  if [ "$RUN_STATUS" = "success" ]; then
    pass "Run completed with status=success"
    break
  elif [ "$RUN_STATUS" = "failed" ]; then
    ERR=$(json_get "$RESP" "error_message")
    fail "Run failed: $ERR"
  fi
done
[ "$RUN_STATUS" = "success" ] || fail "Run did not complete within 60s (last status=$RUN_STATUS)"

# ── 10. Update report ─────────────────────────────────────────────────────────
section "10. Reports — Update"
RESP=$(curl -s -w "\n%{http_code}" -X PUT "$BASE/reports/$REPORT_ID" \
  -H "$AUTH" -H "Content-Type: application/json" \
  -d "{\"name\":\"Test Report (updated)\",\"description\":\"Updated desc\"}")
HTTP=$(echo "$RESP" | tail -1)
[ "$HTTP" = "200" ] && pass "PUT /reports/$REPORT_ID → 200" || fail "PUT /reports/$REPORT_ID → $HTTP"

# ── 11. List runs ─────────────────────────────────────────────────────────────
section "11. Runs — List"
RESP=$(curl -s -w "\n%{http_code}" "$BASE/reports/$REPORT_ID/runs" -H "$AUTH")
HTTP=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | head -1)
[ "$HTTP" = "200" ] || fail "GET /reports/$REPORT_ID/runs → $HTTP"
COUNT=$(json_len "$BODY")
pass "Run history → $COUNT run(s)"

# ── 12. Delete report ─────────────────────────────────────────────────────────
section "12. Reports — Delete"
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE "$BASE/reports/$REPORT_ID" -H "$AUTH")
[ "$STATUS" = "204" ] && pass "DELETE /reports/$REPORT_ID → 204" || fail "DELETE /reports/$REPORT_ID → $STATUS"

# ── Summary ───────────────────────────────────────────────────────────────────
echo -e "\n${GREEN}All tests passed.${NC}"
