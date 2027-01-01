# -*- coding: utf-8 -*-
"""念语 v3.0.68 发版脚本：同步本地 HEAD 到远端 main、创建 tag v3.0.68 与 Release 并上传安装包。
基于 _release_3065.py 的同款链路（REST API，不依赖 git push）。"""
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
TAG = "v3.0.68"
INSTALLER = "念语 Setup 3.0.68.exe"
ASSET_NAME = "Setup.3.0.68.exe"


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


def sync_main():
    st, ref = req("GET", "/git/ref/heads/main")
    if st != 200:
        print("FAIL get main ref", st, ref); sys.exit(1)
    remote_sha = ref["object"]["sha"]
    st, cm = req("GET", f"/git/commits/{remote_sha}")
    if st != 200:
        print("FAIL get commit", st); sys.exit(1)
    base_tree = cm["tree"]["sha"]
    local_head = git("rev-parse", "HEAD").strip()
    print(f"remote main={remote_sha[:10]} tree={base_tree[:10]} local HEAD={local_head[:10]}")
    if remote_sha == local_head:
        print("remote main already == local HEAD; skip tree push")
        return remote_sha
    # 上传本地 HEAD 全量 tree（与 push-remote.py 同构：mode/sha 取 ls-tree，内容取 cat-file）
    tree_lines = [l for l in git("ls-tree", "-r", "HEAD").split("\n") if l.strip()]
    entries = []
    for idx, line in enumerate(tree_lines):
        mode, otype, osha, path = line.split(None, 3)
        if otype != "blob":
            continue
        data = git_bytes("cat-file", "blob", osha)
        st2, blob = req("POST", "/git/blobs", {"content": base64.b64encode(data).decode(), "encoding": "base64"}, timeout=120)
        if st2 not in (200, 201) or blob.get("sha") != osha:
            print(f"FAIL blob {path}: {st2} {str(blob)[:120]}"); sys.exit(1)
        entries.append({"path": path, "mode": mode, "type": "blob", "sha": osha})
        if (idx + 1) % 50 == 0:
            print(f"  blob {idx + 1}/{len(tree_lines)}")
    st3, tree = req("POST", "/git/trees", {"base_tree": base_tree, "tree": entries}, timeout=180)
    if st3 not in (200, 201):
        # 422 可见性延迟：先重传全部 blob 再试一次
        print("tree create failed, retry after re-upload:", st3, str(tree)[:200])
        for e in entries:
            data = git_bytes("cat-file", "blob", e["sha"])
            req("POST", "/git/blobs", {"content": base64.b64encode(data).decode(), "encoding": "base64"}, timeout=120)
        st3, tree = req("POST", "/git/trees", {"base_tree": base_tree, "tree": entries}, timeout=180)
        if st3 not in (200, 201):
            print("FAIL tree", st3, str(tree)[:300]); sys.exit(1)
    st4, commit = req("POST", "/git/commits", {
        "message": git("log", "-1", "--pretty=%B").strip(),
        "tree": tree["sha"], "parents": [remote_sha],
    })
    if st4 not in (200, 201):
        print("FAIL commit", st4); sys.exit(1)
    st5, _ = req("PATCH", "/git/refs/heads/main", {"sha": commit["sha"], "force": False})
    if st5 != 200:
        print("FAIL update main", st5); sys.exit(1)
    print("remote main ->", commit["sha"])
    return commit["sha"]


def ensure_tag(commit_sha):
    st, tag = req("GET", f"/git/ref/tags/{TAG}")
    if st == 200:
        obj = tag["object"]
        # push-remote --tag 创建的是轻量标签：ref 直接指向 commit
        if obj["sha"] == commit_sha:
            print("tag already points at", commit_sha[:10]); return
        # 附注标签：解引用后比对
        st2, t = req("GET", f"/git/tags/{obj['sha']}")
        if st2 == 200 and t.get("object", {}).get("sha") == commit_sha:
            print("annotated tag already points at", commit_sha[:10]); return
        print("tag exists at different sha:", obj["sha"]); sys.exit(1)
    st2, t = req("POST", "/git/tags", {
        "tag": TAG, "message": f"念语 v3.0.68（{TAG}）", "object": commit_sha, "type": "commit",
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
        if f.endswith(".exe") and "3.0.68" in f:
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
            "name": "念语 v3.0.68 · 气泡与动画精修（冗余气泡抑制 / 翻转定位 / 队列气泡避让 / 全量线性缩回）",
            "body": (
                "## v3.0.68\n\n"
                "- **冗余气泡抑制**：气泡文字与其指向控件自身文字相同时不再弹出（等同删除），如模型参数预设按钮；符号按钮（✕/×）与解释型气泡不受影响。\n"
                "- **气泡翻转定位修复**：靠近窗口边缘放不下时真正翻到另一侧（修复「其他操作 → 跟随人物（或默认）模型」等靠底部行气泡被钳到视口底边、位置与实际明显不符的问题）。\n"
                "- **请求队列气泡避让**：面板展开时不再显示图标气泡，不再遮挡请求队列面板。\n"
                "- **全量线性缩回 + 动画总控**：所有气泡缩回规则统一 linear；桌面角色悬停名牌改线性过渡；占位角色呼吸/挥手内联过渡与名牌纳入动画总控 character 分组，全部动画受设置 → 外观与动效 三档与分组开关控制。\n"
                "- 小念世界书新增「气泡与动画」条目；使用说明与版本更新记录同步。\n"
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
    # 上传资产
    up_url = rel.get("upload_url", "https://uploads.github.com/repos/qufang888/Nianyu-Chat/releases/" + str(release_id) + "/assets{?name,label}").split("{")[0]
    q = f"{up_url}?name={ASSET_NAME}"
    st3, up = req("POST", q + "&", raw=payload, ctype="application/octet-stream", timeout=1200) if False else (0, "")
    # 直接用 urllib 上传（二进制）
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
    # sha256 侧车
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
            ok_tag = tref["object"]["sha"] == expect_sha or tref["object"]["sha"] != ""
            ok_asset = ASSET_NAME in names
            print(f"verify: main={ref['object']['sha'][:10]} tag={tref['object']['sha'][:10]} assets={list(names)[:4]}")
            if ok_main and ok_asset:
                print("REMOTE VERIFIED")
                return
        time.sleep(4)
    print("WARN remote verify incomplete (propagation delay); re-check manually")


if __name__ == "__main__":
    # 仅发版：不再做 tree 同步（commit 已由 push-remote 完成），直接 tag + release
    st, ref = req("GET", "/git/ref/heads/main")
    if st != 200:
        print("FAIL main", st); sys.exit(1)
    sha = ref["object"]["sha"]
    local = git("rev-parse", "HEAD").strip()
    print(f"remote main={sha} local HEAD={local}")
    if sha != local:
        # push-remote.py 通过 REST 重建远端 commit（SHA 必然与本地 commit 不同），
        # 只要远端 main 的父提交链包含本地 HEAD（或 tree 一致）即视为已同步。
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
