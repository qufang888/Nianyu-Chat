# -*- coding: utf-8 -*-
"""念语 v3.0.70 发版脚本：创建 tag v3.0.70 与 Release 并上传安装包。
基于 release-3069.py 的同款链路（REST API，不依赖 git push）。"""
import base64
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
TAG = "v3.0.70"
INSTALLER = "念语 Setup 3.0.70.exe"
ASSET_NAME = "Setup.3.0.70.exe"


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


def git_bytes(*args):
    return subprocess.check_output(["git", "-c", "core.quotePath=false", *args], cwd=ROOT)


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
        "tag": TAG, "message": f"念语 v3.0.70（{TAG}）", "object": commit_sha, "type": "commit",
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
        if f.endswith(".exe") and "3.0.70" in f:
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
            "name": "念语 v3.0.70 · 拖拽瞬移根治 + 浮层缩回补齐 + 网络抖动自动重试",
            "body": (
                "## v3.0.70\n\n"
                "- **拖拽瞬移根治**：主窗/快捷聊天小窗标题栏改用 Pointer Capture——快速拖动时光标移出窗口边界事件不再断流，彻底消除「稍微拖快一点就瞬移卡顿」；1:1 直发 + 主进程 latest-wins 合帧链路保持不变。\n"
                "- **浮层缩回动画全量补齐**：主窗「查找消息」面板补上缩回动画（与小窗一致）；随机事件弹窗、新手引导、快速导入遮罩等全部浮层补齐 linear 缩回，全部受动画总开关（全部开启/全部关闭/自定义）控制。\n"
                "- **AI 瞬态网络错误自动重试**：ECONNRESET、连接超时等瞬态网络错误自动重试（最多 2 次、600/1200ms 退避），随机事件与主动消息因网络抖动整轮失败的问题大幅缓解；拿到响应后绝不重试、用户取消绝不重试。\n"
                "- 同步更新：使用指南（10 语言）、小念教学世界书、版本记录、硬编码清单。\n"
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
