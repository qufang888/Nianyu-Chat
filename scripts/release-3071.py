# -*- coding: utf-8 -*-
"""念语 v3.0.71 发版脚本：创建 tag v3.0.71 与 Release 并上传安装包。
基于 release-3070.py 的同款链路（REST API，不依赖 git push）。"""
import hashlib
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

TOKEN = os.environ.get("NIANYU_GH_TOKEN", "")
API = "https://api.github.com/repos/qufang888/Nianyu-Chat"
ROOT = r"H:/NY/Nianyu-v3.0.59-github"
TAG = "v3.0.71"
ASSET_NAME = "Setup.3.0.71.exe"


def req(method, url, body=None, ctype="application/json", raw=None, timeout=60):
    path = url if url.startswith("http") else API + url
    data = raw if raw is not None else (json.dumps(body).encode("utf-8") if body is not None else None)
    for i in range(6):
        try:
            r = urllib.request.Request(
                path, data=data, method=method,
                headers={
                    "Authorization": f"Bearer {TOKEN}",
                    "Accept": "application/vnd.github+json",
                    "User-Agent": "nianyu-release-push",
                    "X-GitHub-Api-Version": "2022-11-28",
                    "Content-Type": ctype,
                },
            )
            with urllib.request.urlopen(r, timeout=timeout) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            text = e.read().decode("utf-8", "ignore")
            if e.code in (429, 500, 502, 503) and i < 5:
                time.sleep(2 * (i + 1)); continue
            return e.code, text
        except Exception as e:
            if i < 5:
                time.sleep(2 * (i + 1)); continue
            return 0, str(e)
    return 0, "exhausted"


def git(*args):
    return subprocess.check_output(["git", "-c", "core.quotePath=false", *args], cwd=ROOT).decode("utf-8", "replace")


def ensure_tag(commit_sha):
    st, tag = req("GET", f"/git/ref/tags/{TAG}")
    if st == 200:
        obj = tag["object"]
        if obj["sha"] == commit_sha:
            print("tag already points at", commit_sha[:10]); return
        st2, t = req("GET", f"/git/tags/{obj['sha']}")
        if st2 == 200 and t.get("object", {}).get("sha") == commit_sha:
            print("annotated tag already points at", commit_sha[:10]); return
        print("tag exists at different sha:", obj["sha"]); sys.exit(1)
    st2, t = req("POST", "/git/tags", {
        "tag": TAG, "message": f"念语 v3.0.71（{TAG}）", "object": commit_sha, "type": "commit",
    })
    if st2 not in (200, 201):
        print("FAIL create tag", st2, str(t)[:200]); sys.exit(1)
    st3, _ = req("POST", "/git/refs", {"ref": f"refs/tags/{TAG}", "sha": t["sha"]})
    if st3 not in (200, 201):
        print("FAIL create tag ref", st3); sys.exit(1)
    print("tag created", TAG)


def find_installer():
    d = os.path.join(ROOT, "release")
    for f in sorted(os.listdir(d)):
        if f.endswith(".exe") and "3.0.71" in f:
            return os.path.join(d, f)
    return None


def upload_release():
    inst = find_installer()
    if not inst:
        print("FAIL installer not found in release/"); sys.exit(1)
    size = os.path.getsize(inst)
    with open(inst, "rb") as f:
        payload = f.read()
    sha = hashlib.sha256(payload).hexdigest()
    print(f"installer={os.path.basename(inst)} size={size} sha256={sha}")
    st, rel = req("GET", f"/releases/tags/{TAG}")
    if st == 200:
        release_id = rel["id"]
        print("release exists:", rel.get("html_url", ""))
    else:
        body = {
            "tag_name": TAG,
            "name": "念语 v3.0.71 · 拖动彻底顺滑（主进程轮询驱动）+ 主题切换全量顺滑",
            "body": (
                "## v3.0.71\n\n"
                "- **拖动彻底顺滑（主进程轮询驱动）**：拖动会话期由主进程直接轮询光标驱动窗口（8ms 采样 + latest-wins 节流），窗口位置不再依赖渲染层事件处理速度——渲染层再忙也不会「卡住→瞬移」。覆盖主窗与快捷聊天小窗；极限速度（约 0.5 秒划过整屏）实测最长停顿 ≤13ms、松手无追尾瞬移。渲染层 1:1 直发链路保留作兜底，带 300ms 心跳护栏防失控。\n"
                "- **主题切换全量顺滑**：对 14 套主题逐对差分 74 个跨主题令牌，全部纳入平滑插值路径；补齐 `--radius` / `--radius-sm` 长度插值（切换时圆角不再单帧跳变）；连切主题/渲染抖动时快照续接加固，不再瞬跳终值。0.3s 分段线性缓动维持不变。\n"
                "- 同步更新：版本记录、使用说明、10 语言使用指南、硬编码清单。\n"
                "- SHA-256（见下方 Assets）与安装包一一对应。"
            ),
            "draft": False,
            "prerelease": False,
        }
        st2, rel = req("POST", "/releases", body, timeout=120)
        if st2 not in (200, 201):
            print("FAIL create release", st2, str(rel)[:300]); sys.exit(1)
        release_id = rel["id"]
        print("release created", rel.get("html_url", ""))
    up_url = rel.get("upload_url", "https://uploads.github.com/repos/qufang888/Nianyu-Chat/releases/" + str(release_id) + "/assets{?name,label}").split("{")[0]
    q = f"{up_url}?name={ASSET_NAME}"
    for attempt in range(4):
        try:
            r = urllib.request.Request(q, data=payload, method="POST", headers={
                "Authorization": f"Bearer {TOKEN}",
                "Content-Type": "application/octet-stream",
                "Content-Length": str(size),
                "User-Agent": "nianyu-release-push",
            })
            with urllib.request.urlopen(r, timeout=1800) as resp:
                asset = json.loads(resp.read().decode("utf-8"))
            print("asset uploaded:", asset.get("name"), asset.get("size"), asset.get("state"))
            break
        except Exception as e:
            print("asset upload retry", attempt, repr(e)[:160])
            time.sleep(3 * (attempt + 1))
    else:
        print("FAIL asset upload"); sys.exit(1)
    sha_name = ASSET_NAME + ".sha256"
    st4, up2 = req("POST", f"{up_url}?name={sha_name}", raw=(sha + "  " + ASSET_NAME + "\n").encode(), ctype="text/plain", timeout=120)
    if st4 not in (200, 201):
        print("FAIL sha asset", st4, str(up2)[:200]); sys.exit(1)
    print("sha256 asset uploaded")
    return sha


def verify_remote(expect_sha):
    for _ in range(8):
        st, ref = req("GET", "/git/ref/heads/main")
        st2, tref = req("GET", f"/git/ref/tags/{TAG}")
        st3, rel = req("GET", f"/releases/tags/{TAG}")
        if st == 200 and st2 == 200 and st3 == 200:
            assets = rel.get("assets", [])
            names = {a["name"]: a["size"] for a in assets}
            ok_main = ref["object"]["sha"] == expect_sha
            ok_asset = ASSET_NAME in names
            print(f"verify: main={ref['object']['sha'][:10]} tag={tref['object']['sha'][:10]} assets={list(names)[:4]}")
            if ok_main and ok_asset:
                print("REMOTE VERIFIED")
                return
        time.sleep(4)
    print("WARN remote verify incomplete (propagation delay); re-check manually")


if __name__ == "__main__":
    st, ref = req("GET", "/git/ref/heads/main")
    if st != 200:
        print("FAIL main", st); sys.exit(1)
    sha = ref["object"]["sha"]
    local = git("rev-parse", "HEAD").strip()
    print(f"remote main={sha} local HEAD={local}")
    if sha != local:
        st_c, cm = req("GET", f"/git/commits/{sha}")
        remote_tree = cm.get("tree", {}).get("sha") if st_c == 200 else None
        loc_tree = git("rev-parse", "HEAD^{tree}").strip()
        if st_c != 200 or remote_tree != loc_tree:
            print(f"remote main != local HEAD 且 tree 不一致（remote_tree={remote_tree} local_tree={loc_tree}）—— 请先运行 push-remote.py 同步 commit")
            sys.exit(1)
        print("REST 重建 commit 导致 SHA 不同，但 tree 一致 → 视为已同步")
    ensure_tag(sha)
    expect_sha = sha
    sha256 = upload_release()
    verify_remote(expect_sha)
    print("ALL DONE")
