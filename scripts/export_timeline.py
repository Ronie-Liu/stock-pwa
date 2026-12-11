# -*- coding: utf-8 -*-
"""导出每日当日履历（多空净差 + 同花顺全A涨幅 5 分钟）到 data/timeline，供手机端静态页读取"""
import datetime
import json
import os
import subprocess
import sys
import time

import duckdb

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

DB = r"D:\QuantDB\quant.duckdb"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "timeline")
START = "2026-06-01"
PUSH = "--no-push" not in sys.argv
HALF = (0, 5, 11, 17, 23, 24, 29, 35, 41, 47)


def slot_clock(slot):
    m = 575 + slot * 5 if slot < 24 else 785 + (slot - 24) * 5
    return "%02d:%02d" % (m // 60, m % 60)


def connect():
    for _ in range(60):
        try:
            return duckdb.connect(DB, read_only=True)
        except Exception:
            time.sleep(10)
    raise SystemExit("数据库被占用，读取失败")


con = connect()
con.execute("SET threads=4")
rows = con.execute("""
select m.date, m.slot,
  sum(case when b.open/b.prev_close-1 >= .019998 and m.close*d.px_factor/b.prev_close-1 >= .049998 then 1 else 0 end) chase,
  sum(case when b.open/b.prev_close-1 <= -.019998 and m.close*d.px_factor/b.prev_close-1 >= .029998 then 1 else 0 end) bottom,
  sum(case when b.open/b.prev_close-1 >= .019998 and m.close*d.px_factor/b.prev_close-1 <= -.029998 then 1 else 0 end) ex,
  sum(case when b.open/b.prev_close-1 <= -.019998 and m.close*d.px_factor/b.prev_close-1 <= -.049998 then 1 else 0 end) panic
from min5 m
join bars b on m.date=b.date and m.code=b.code
join min5_day d on m.date=d.date and m.code=d.code
where m.date >= cast(? as date) and b.prev_close > 0 and b.open > 0
  and d.px_factor > 0 and m.close > 0
group by 1,2 order by 1,2
""", [START]).fetchall()
ixrows = con.execute(
    "select trade_date, slot, close from idx_883957_min5 where close > 0 "
    "order by trade_date, slot").fetchall()
import pandas as pd

cmem = con.execute("select board_name, code from concept_final").df()
bstart = (datetime.date.fromisoformat(START) - datetime.timedelta(days=45)).isoformat()
px = con.execute(
    "select code, cast(date as varchar) d, close, amount from bars "
    "where date >= cast(? as date) and close > 0 and amount > 0", [bstart]).df()
con.close()

g = None
try:
    px["d"] = px.d.str[:10]
    px = px.sort_values(["code", "d"])
    gp = px.groupby("code")
    px["r1"] = gp.close.pct_change(1)
    for n in (5, 10, 20):
        px["r%d" % n] = gp.close.pct_change(n)
    for n in (1, 2, 3, 4, 5):
        px["f%d" % n] = gp.close.shift(-n) / px.close - 1
    px["amt_d"] = px.amount - gp.amount.shift(1)
    m = px.merge(cmem, on="code")
    g = m.groupby(["d", "board_name"]).agg(
        chg=("r1", "mean"), chg5=("r5", "mean"), chg10=("r10", "mean"), chg20=("r20", "mean"),
        t1=("f1", "mean"), t2=("f2", "mean"), t3=("f3", "mean"), t4=("f4", "mean"),
        t5=("f5", "mean"), amt=("amount", "sum"), amt_inc=("amt_d", "sum"),
        n=("code", "size")).reset_index()
    g["amt_inc"] = g.amt_inc / 1e8
except Exception as e:
    print("概念计算失败:", e)

basic = {}
if g is not None and len(g):
    def fx(v):
        return None if v is None or pd.isna(v) else round(float(v) * 100, 2)
    def fa(v):
        return None if v is None or pd.isna(v) else round(float(v), 2)
    gg1 = g.dropna(subset=["amt_inc"])
    for d, gg in gg1.groupby("d"):
        if d < START:
            continue
        lose = set(gg.nsmallest(10, "chg").board_name)
        shrink = set(gg.nsmallest(10, "amt_inc").board_name)
        inter = lose & shrink
        arr = []
        for nm in inter:
            r = gg[gg.board_name == nm].iloc[0]
            arr.append({"name": nm, "chg": fx(r.chg), "amt_inc": fa(r.amt_inc),
                        "chg20": fx(r.chg20), "chg10": fx(r.chg10), "chg5": fx(r.chg5),
                        "t1": fx(r.t1), "t2": fx(r.t2), "t3": fx(r.t3),
                        "t4": fx(r.t4), "t5": fx(r.t5)})
        basic[d] = sorted(arr, key=lambda x: (x["chg"] is None, x["chg"]))

nets = {}
for d, s, c, bt, ex, pa in rows:
    nets.setdefault(str(d)[:10], {})[int(s)] = (int(c), int(bt), int(ex), int(pa))

idxmap, last_px = {}, {}
for d, s, c in ixrows:
    d = str(d)[:10]
    idxmap.setdefault(d, {})[int(s)] = float(c)
    last_px[d] = float(c)

days = sorted(d for d in idxmap if d >= START)
pc = {}
for i, d in enumerate(days):
    pc[d] = last_px[days[i - 1]] if i else None

os.makedirs(OUT, exist_ok=True)
written, changed = [], 0
for d in days:
    if d not in nets or not pc.get(d):
        continue
    m = idxmap[d]
    base = pc[d]
    slots = sorted(s for s in nets[d] if s in m)
    if len(slots) < 40:
        continue
    pts = []
    for s in slots:
        c, bt, ex, pa = nets[d][s]
        pts.append({"slot": s, "t": slot_clock(s), "net": c + bt - ex - pa,
                    "chg": round((m[s] / base - 1) * 100, 2),
                    "bull": c + bt, "bear": ex + pa,
                    "chase": c, "bottom": bt, "ex": ex, "panic": pa})
    ns = [p["net"] for p in pts]
    cs = [p["chg"] for p in pts]
    mx, mn = max(ns), min(ns)
    hx, lx = max(cs), min(cs)
    obj = {
        "date": d,
        "points": pts,
        "net": {"open": ns[0], "close": ns[-1], "max": mx, "min": mn,
                "max_t": next(p["t"] for p in pts if p["net"] == mx),
                "min_t": next(p["t"] for p in pts if p["net"] == mn)},
        "index": {"name": "同花顺全A", "open": cs[0], "close": cs[-1], "high": hx, "low": lx,
                  "high_t": next(p["t"] for p in pts if p["chg"] == hx),
                  "low_t": next(p["t"] for p in pts if p["chg"] == lx)},
        "half": [p for p in pts if p["slot"] in HALF],
        "concepts": basic.get(d, []),
    }
    fp = os.path.join(OUT, d + ".json")
    txt = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    old = None
    if os.path.isfile(fp):
        with open(fp, encoding="utf-8") as f:
            old = f.read()
    if old != txt:
        with open(fp, "w", encoding="utf-8") as f:
            f.write(txt)
        changed += 1
    written.append(d)

index = {"updated": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
         "dates": written}
fp = os.path.join(OUT, "index.json")
old = None
if os.path.isfile(fp):
    with open(fp, encoding="utf-8") as f:
        old = f.read()
txt = json.dumps(index, ensure_ascii=False, separators=(",", ":"))
if old != txt:
    with open(fp, "w", encoding="utf-8") as f:
        f.write(txt)

print("导出 %d 个交易日，更新 %d 个文件" % (len(written), changed))
if not written:
    raise SystemExit(0)

if PUSH:
    def run(cmd):
        r = subprocess.run(cmd, cwd=ROOT, shell=True, capture_output=True, text=True)
        if r.returncode != 0:
            print("git 失败:", cmd, r.stdout, r.stderr)
        return r.returncode == 0

    run("git add data/timeline")
    r = subprocess.run("git diff --cached --quiet", cwd=ROOT, shell=True)
    if r.returncode != 0:
        ok = run('git commit -m "当日履历数据更新 %s"' % datetime.datetime.now().strftime("%m/%d"))
        if ok:
            run("git push origin main")
            print("已推送")
    else:
        print("无变化，跳过提交")
