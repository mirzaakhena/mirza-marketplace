#!/usr/bin/env python3
"""Counts behind AUDIT_PEMAKAIAN.md. Read only: apart from its standard output it writes only a throw-away copy
of one application in the system temporary folder, to run `check` on it (needs `npm ci` in this repository).

    python3 -I audit/count.py > audit/hasil.txt
    python3 -I audit/count.py --candidates      # review lines behind audit/review_findings.tsv

Everything is pinned so that a second run gives the same numbers: repositories are read at the commits
below (not their working trees) and transcript entries after CUTOFF are ignored. What is not pinned:
the transcripts themselves (Claude Code may delete old ones) and the one application folder without git.
"""
import collections, glob, json, os, re, subprocess, sys, tempfile

CUTOFF = "2026-12-08T14:00:00"  # UTC; the audit ticket was created minutes later, so the audit does not count itself
HOME = os.path.expanduser("~")
WORK = os.path.join(HOME, "Workspace")
PROJECTS = os.path.join(HOME, ".claude", "projects")
SKELETO = (os.path.join(WORK, "skeleto"), "6de5a57")
APPS = [  # label, folder, commit, period of its commits
    ("A1", "nukitu-old3", "92f3fb5", "2026-11-16..11-18"),
    ("A2", "nukitu-old4", "f4d2bce", "2026-11-19..11-22"),
    ("A3", "nukitu-2612031930", "f559fd3", "2026-11-23..12-01"),
    ("A4", "nukitu", "5d2c50d", "2026-12-03..12-08"),
]
PREFIX = "-Users-mirza-Workspace-"
APP_PROJECTS = ["nukitu", "nukitu-2612031930", "nukitu-mockup", "nukitu-mockup-old"]
FRAMEWORK_PROJECTS = ["skeleto", "review-skeleto"]
SINCE = "2026-11-23"  # first day of the first application built after the numbered rules existed (A3)
BULK = 15  # one written block naming more rules than this is a walk-through of the rule list, not a use of each
RULE = re.compile(r"\b(ENT|UC|GW|CTL|ACT|WRP|CFG|KOM|DEV|UTG)-(\d+)\b")


def git(repo, *args):
    return subprocess.run(["git", "-C", repo, *args], capture_output=True, check=True).stdout.decode("utf-8", "replace")


def tree(repo, commit):
    """Every tracked file of one commit as {path: text}, without vendored or binary files."""
    paths = [p for p in git(repo, "ls-tree", "-r", "-z", "--name-only", commit).split("\0")
             if p and not re.search(r"(^|/)(vendor|node_modules|dist)/|\.(tgz|png|jpg|jpeg|pdf|ico|woff2?|ttf|zip|jar|webp)$", p)
             and not p.endswith("package-lock.json")]
    request = "".join(f"{commit}:{p}\n" for p in paths).encode()
    out = subprocess.run(["git", "-C", repo, "cat-file", "--batch"], input=request, capture_output=True, check=True).stdout
    files, at = {}, 0
    for p in paths:
        end = out.index(b"\n", at)
        size = int(out[at:end].split()[-1])
        files[p] = out[end + 1:end + 1 + size].decode("utf-8", "replace")
        at = end + 2 + size
    return files


def listing(text):
    """A whole document or block that walks through the rule list."""
    return len({f"{a}-{b}" for a, b in RULE.findall(text)}) > BULK


def uses(code, title, text):
    """Does this document use the rule: not a bulk list, and at least one line naming it that is not a copy of its heading."""
    return not listing(text) and any(re.search(rf"\b{code}\b", line) and title not in line for line in text.split("\n"))


def head(title):
    print(f"\n=== {title} ===")


def words(text):
    return len(text.split())


# ---------------------------------------------------------------- Skeleto itself

SKEL = tree(*SKELETO)


def rules():
    """Numbered rules of docs/: code -> level, words, title, who checks it, first day it existed."""
    found = {}
    for path, text in sorted(SKEL.items()):
        if not path.startswith("docs/"):
            continue
        level = None
        parts = re.split(r"(?m)^(?=#{2,3} )", text)
        for part in parts:
            if part.startswith("## "):
                level = "Opsional" if "opsional" in part.split("\n")[0].lower() else "Wajib"
            m = re.match(r"### ([A-Z]+-\d+)\. (.*)", part)
            if m:
                found[m[1]] = {"level": level, "words": words(part), "title": m[2].strip(), "doc": path}
    for line in SKEL["REVIEW_CHECKLIST.md"].split("\n"):
        cells = [c.strip() for c in line.split("|")]
        if len(cells) >= 6 and cells[1] in found:
            found[cells[1]]["checker"] = re.split(r"[:;,]", cells[4])[0]
    for code, rule in found.items():
        days = git(SKELETO[0], "log", "--reverse", "--format=%as", f"-S### {code}. ", SKELETO[1], "--", "docs").split()
        rule["since"] = days[0] if days else "?"
    return found


CAPABILITIES = [  # number, name, documents, code, tests (paths of the Skeleto repository; a trailing * matches a prefix)
    ("1+2", "Merangkai + pagar startup", ["README.md"], ["src/*"],
     ["test/decorator.test.ts", "test/dependency.test.ts", "test/scanner.test.ts", "test/skeleto.test.ts", "test/type.test.ts", "test/fixture.ts"]),
    ("3", "Pembungkus", ["docs/teknis/wrapper.md"], [], []),
    ("4", "Dokumen aturan + daftar review",
     ["docs/README.md", "docs/konsep/*", "docs/teknis/komponen.md", "docs/teknis/config.md", "docs/proses/pengembangan.md", "REVIEW_CHECKLIST.md"], [], ["test/readme.test.ts"]),
    ("5", "Celah, asumsi, keputusan di kode", ["docs/proses/utang-teknis.md"],
     ["packages/explorer/src/id.ts", "packages/explorer/src/check/id.ts", "packages/explorer/src/check/queue.ts", "packages/explorer/src/check/skeleton.ts", "packages/explorer/src/view/queue.ts"],
     ["packages/explorer/test/id.test.ts", "packages/explorer/test/check_id.test.ts", "packages/explorer/test/check_queue.test.ts", "packages/explorer/test/check_skeleton.test.ts"]),
    ("6", "Tahap depan", ["docs/proses/tahap-depan.md", "skills/discovery/SKILL.md", "agents/modeler.md"], [], ["test/agent-modeler.test.ts", "test/skill-discovery.test.ts"]),
    ("7", "Pemeriksa kode (check)", ["packages/explorer/README.md"],
     ["packages/explorer/src/check*", "packages/explorer/src/read.ts", "packages/explorer/src/flow.ts", "packages/explorer/src/source.ts", "packages/explorer/src/type.ts",
      "packages/explorer/src/area.ts", "packages/explorer/src/command.ts", "packages/explorer/src/cli.ts", "packages/explorer/src/print.ts", "packages/explorer/src/contract.ts"],
     ["packages/explorer/test/check_*", "packages/explorer/test/read.test.ts", "packages/explorer/test/command.test.ts"]),
    ("8", "Halaman viewer", [], ["packages/explorer/src/view/*", "packages/explorer/src/build.ts", "packages/explorer/src/plan.ts", "packages/explorer/src/business.ts", "packages/explorer/src/complexity.ts"],
     ["packages/explorer/test/build.test.ts", "packages/explorer/test/component.test.ts", "packages/explorer/test/wires.test.ts", "packages/explorer/test/plan.test.ts", "packages/explorer/test/area.test.ts"]),
    ("9", "Alat bantu tes", [], ["packages/explorer/src/transition.ts", "packages/explorer/src/result.ts", "packages/explorer/src/affected.ts"],
     ["packages/explorer/test/transition.test.ts", "packages/explorer/test/combination.test.ts", "packages/explorer/test/merge*", "packages/explorer/test/example_transition.test.ts",
      "packages/explorer/test/affected.test.ts", "packages/explorer/test/memory_library.ts"]),
    ("10", "Tampilan tes langsung", [], ["packages/explorer/src/reporter.ts", "packages/explorer/src/view/live.ts"], ["packages/explorer/test/reporter.test.ts"]),
    ("11", "Sambungan HTTP", ["packages/express/README.md"], ["packages/express/src/*"], ["packages/express/test/*"]),
    ("12", "Pemasang dan skill", ["skills/skeleto/SKILL.md"], ["skills/skeleto/scripts/*", ".claude-plugin/*"], ["test/skill.test.ts", "test/plugin.test.ts"]),
    ("13", "Bentuk baku ActionHandler/Context", ["docs/teknis/action.md", "docs/teknis/use-case-gateway-bawaan.md"], [], []),
]


def costs():
    head("Biaya per kemampuan (repo skeleto di commit %s): kata dokumen, baris kode, baris tes, commit (tanpa merge, sejak 2026-11-16)" % SKELETO[1])
    owner = {}
    for kind in (2, 3, 4):
        # exact paths claim a file first, then the longest prefix
        pairs = [(pattern, cap[0]) for cap in CAPABILITIES for pattern in cap[kind]]
        for pattern, number in sorted(pairs, key=lambda p: (p[0].endswith("*"), -len(p[0]))):
            for path in SKEL:
                if path == pattern or (pattern.endswith("*") and path.startswith(pattern[:-1])):
                    owner.setdefault(path, (number, kind))
    total = collections.Counter()
    for number, name, *_ in CAPABILITIES:
        mine = lambda kind: [p for p, o in owner.items() if o == (number, kind)]
        docs = sum(words(SKEL[p]) for p in mine(2))
        code = sum(SKEL[p].count("\n") for p in mine(3))
        tests = sum(SKEL[p].count("\n") for p in mine(4))
        total.update(docs=docs, code=code, tests=tests)
        paths = mine(2) + mine(3) + mine(4)
        commits = len(git(SKELETO[0], "log", "--no-merges", "--format=%h", SKELETO[1], "--", *paths).split()) if paths else 0
        print(f"{number:>4} | {name} | kata={docs} | kode={code} baris | tes={tests} baris | commit yang menyentuhnya={commits}")
    print(f"jumlah | kata={total['docs']} | kode={total['code']} | tes={total['tests']}")
    rest = sorted(p for p in SKEL if p not in owner and not p.startswith((".kerjaan2/", "packages/explorer/example/", "packages/express/example/"))
                  and not re.search(r"(package|tsconfig)[\w.-]*\.json$|\.expected\.json$", p))
    print("berkas yang tidak masuk 13 kemampuan:", ", ".join(f"{p} ({SKEL[p].count(chr(10))} baris)" for p in rest))
    head("Kata yang dibaca agent per dokumen (commit %s)" % SKELETO[1])
    for p in sorted(SKEL):
        if p.startswith("docs/") or p in ("REVIEW_CHECKLIST.md", "skills/skeleto/SKILL.md", "skills/discovery/SKILL.md", "agents/modeler.md", "README.md"):
            print(f"{words(SKEL[p]):>6} {p}")


# ---------------------------------------------------------------- applications

def marker(name):
    return re.compile(r"(?m)^\s*(?:/\*\*\s*|\*\s*)@%s\b" % name)


CODE_COUNTS = [
    ("@Config", marker("Config")), ("@Wrapper", marker("Wrapper")), ("@Gateway", marker("Gateway")), ("@UseCase", marker("UseCase")),
    ("@Transaction", marker("Transaction")), ("@Logging", marker("Logging")), ("alias ActionHandler<", re.compile(r"=\s*ActionHandler<")),
    ("config asinkron (: Promise<X> bertanda @Config)", re.compile(r"@Config\b[^\n]*\n\s*\*/\s*\nexport (?:async )?function \w+\([^)]*\)\s*:\s*Promise<")),
    ("Skeleto.start(", re.compile(r"Skeleto\.start\(")), ("opsi decorators", re.compile(r"Skeleto\.start\([^;]*decorators", re.S)), ("opsi exclude", re.compile(r"\bexclude\s*:|DEFAULT_EXCLUDE")),
    ("getContainer(", re.compile(r"getContainer\(")), ("getMetadata(", re.compile(r"getMetadata\(")), ("mainDecorator / additionalDecorators", re.compile(r"mainDecorator|additionalDecorators")),
    ("@Entity", marker("Entity")), ("@State", marker("State")), ("@Ref", re.compile(r"@Ref\s*\{")), ("@Area", marker("Area")),
    ('"actor"', re.compile(r'@UseCase\s*\{[^\n]*"actor"')), ('"transitions"', re.compile(r'"transitions"\s*:')), ('"risk": true', re.compile(r'"risk"\s*:\s*true')),
    ("// TechDebt <id>:", re.compile(r"//\s*TechDebt [0-9A-Z]{6}\b")), ("// TechDebt Planned", re.compile(r"//\s*TechDebt Planned")), ("// TechDebt Shortcut", re.compile(r"//\s*TechDebt Shortcut")),
    ("// TechDebt bentuk lain", re.compile(r"//\s*TechDebt(?! [0-9A-Z]{6}\b| Planned| Shortcut)")), ("// Decision", re.compile(r"//\s*Decision [0-9A-Z]{6}\b")),
    ("// Assumption", re.compile(r"//\s*Assumption [0-9A-Z]{6}\b")), ("// Recommendation", re.compile(r"//\s*Recommendation [0-9A-Z]{6}\b")), ("rujukan (:id)", re.compile(r"\(:[0-9A-Z]{6}\)")),
    ("// Step:", re.compile(r"//\s*Step:")), ("assertTransition(", re.compile(r"\bassertTransition\(")), ("assertCombination(", re.compile(r"\bassertCombination\(")),
    ("test.todo(", re.compile(r"\btest\.todo\(")), ("baris import dari skeleto-express", re.compile(r"from [\"']skeleto-express[\"']")),
]


def applications(trees):
    head("Isi aplikasi (kode .ts di commit yang dipatok, tanpa vendor); kolom: " + ", ".join(f"{a[0]}={a[1]}@{a[2]} {a[3]}" for a in APPS))
    code = {label: {p: t for p, t in files.items() if re.search(r"\.tsx?$", p) and not p.startswith(".kerjaan2/")} for label, files in trees.items()}
    print(f"{'hitungan':<48}" + "".join(f"{label:>8}" for label in trees))
    print(f"{'berkas .ts/.tsx':<48}" + "".join(f"{len(code[label]):>8}" for label in trees))
    for name, pattern in CODE_COUNTS:
        print(f"{name:<48}" + "".join(f"{sum(len(pattern.findall(t)) for t in code[label].values()):>8}" for label in trees))
    for label, files in trees.items():
        wrappers = []
        for t in code[label].values():
            wrappers += re.findall(r"@Wrapper\b[\s\S]{0,200}?function (\w+)", t)
        glossary = [p for p in files if re.search(r"^docs/GLOSSARY\.md$", p)]
        package = json.loads(files.get("package.json", "{}"))
        deps = sorted(k for k in {**package.get("dependencies", {}), **package.get("devDependencies", {})} if k.startswith("skeleto"))
        print(f"{label}: wrapper={sorted(set(wrappers))} paket={deps} 'check' di npm test={'skeleto-explorer check' in package.get('scripts', {}).get('test', '')}"
              f" reporter langsung di npm test={'skeleto-explorer/reporter' in package.get('scripts', {}).get('test', '')}"
              f" glosarium={[f'{p} ({words(files[p])} kata)' for p in glossary]} berkas docs/={sum(p.startswith('docs/') for p in files)}")
    folder = os.path.join(WORK, "nukitu-usulan-modeler-v1")
    texts = [open(p, encoding="utf-8", errors="replace").read() for p in sorted(glob.glob(folder + "/src/**/*.ts", recursive=True))]
    print(f"nukitu-usulan-modeler-v1 (folder tanpa git, dibaca apa adanya): {len(texts)} berkas .ts, @UseCase={sum(len(marker('UseCase').findall(t)) for t in texts)}")


def shapes(trees):
    """What the code itself shows about rules that can be seen without judgement; (matching, of how many)."""
    head("Aturan yang jejaknya bisa dilihat langsung di kode (A4 = nukitu@5d2c50d): memenuhi / dari")
    files = {p: t for p, t in trees["A4"].items() if p.endswith(".ts")}
    under = lambda prefix: {p: t for p, t in files.items() if p.startswith(prefix) and not p.endswith(".test.ts")}
    source, usecases, entities, controllers = under("src/"), under("src/usecase/"), under("src/entity/"), under("src/controller/")
    tests = {p: t for p, t in files.items() if p.endswith(".test.ts") and p.startswith(("test/", "main_test/"))}
    marked = [(kind, name, data) for t in source.values() for data, name in re.findall(r"/\*\*((?:(?!\*/)[\s\S])*)\*/\s*\n(?:\s*//[^\n]*\n)*export function (\w+)", t)
              for kind in re.findall(r"(?m)^\s*\*?\s*@(UseCase|Gateway|Config|Wrapper)\b", data)]
    gateways = [m for m in marked if m[0] == "Gateway"]
    cases = [m for m in marked if m[0] == "UseCase"]
    rows = [
        ("KOM-5 fungsi komponen bernama impl...", sum(name.startswith("impl") for _, name, _ in marked), len(marked)),
        ("ACT-4 alias ActionHandler yang ditulis / jumlah use case dan gateway", sum(len(re.findall(r"=\s*ActionHandler<", t)) for t in source.values()), len(gateways) + len(cases)),
        ("GW-16 gateway menyebut system", sum('"system"' in data for _, _, data in gateways), len(gateways)),
        ("GW-17 gateway menyebut kind", sum('"kind"' in data for _, _, data in gateways), len(gateways)),
        ("UC-17 use case menyebut actor", sum('"actor"' in data for _, _, data in cases), len(cases)),
        ("UC-18 use case menulis transitions", sum('"transitions"' in data for _, _, data in cases), len(cases)),
        ("UC-20 berkas use case yang punya // Step:", sum("// Step:" in t for t in usecases.values() if "@UseCase" in t), sum("@UseCase" in t for t in usecases.values())),
        ("UC-2 berkas use case berisi tepat satu use case", sum(len(marker("UseCase").findall(t)) == 1 for t in usecases.values() if "@UseCase" in t), sum("@UseCase" in t for t in usecases.values())),
        ("UC-9 use case tidak mengimpor implementasi gateway", sum(not re.search(r"from \"[./]*gateway/memory/", t) for t in usecases.values()), len(usecases)),
        ("ENT-4 entity tidak mengimpor luar entity", sum(not re.search(r"(?m)from \"(?!\./)[^\"]*\"", t) for t in entities.values()), len(entities)),
        ("CTL-1 controller tidak mengimpor gateway", sum(not re.search(r"from \"[./]*gateway/", t) for t in controllers.values()), len(controllers)),
        ("UC-14 berkas tes tanpa new Date() / Date.now()", sum(not re.search(r"new Date\(\)|Date\.now\(\)", t) for t in tests.values()), len(tests)),
        ("UTG-1 baris penanda tanpa nomor tiket", sum(not re.search(r"\b26\d{10}\b", line) for t in source.values() for line in t.split("\n") if re.search(r"//\s*(TechDebt|Decision|Assumption|Recommendation) ", line)),
         sum(bool(re.search(r"//\s*(TechDebt|Decision|Assumption|Recommendation) ", line)) for t in source.values() for line in t.split("\n"))),
    ]
    for name, good, total in rows:
        print(f"{name}: {good} / {total}")
    seen = {name.split()[0]: ("dipatuhi" if good >= total else "sebagian") for name, good, total in rows}
    # rules about a marker or comment form: its presence in the code shows the rule was followed somewhere
    for code, pattern in [("ENT-10", r"@Entity\b"), ("ENT-11", r"@State\b"), ("ENT-12", r'"phases"'), ("ENT-13", r'"derivedFrom"'), ("ENT-14", r"@Ref\s*\{"), ("UC-19", r'"risk"\s*:\s*true'),
                          ("UC-22", r"assertTransition\("), ("DEV-5", r"@Area\b"), ("UC-16", r"@Transaction\b"), ("UTG-7", r"// (Assumption|Recommendation) "), ("UTG-6", r"// Decision "), ("UTG-9", r"\(:[0-9A-Z]{6}\)")]:
        if any(re.search(pattern, t) for t in files.values()):
            seen[code] = "dipakai"
    if seen.get("UC-18") == "sebagian":
        seen["UC-18"] = "dipakai"  # only use cases that move a state write transitions
    print(f"ENT-12 keadaan berfase: {sum(len(re.findall(r'\"phases\"', t)) for t in source.values())}; ENT-13 derivedFrom: {sum(len(re.findall(r'\"derivedFrom\"', t)) for t in source.values())}")
    return seen


def check_now():
    head("`skeleto-explorer check` (commit repo ini) atas salinan nukitu@5d2c50d")
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with tempfile.TemporaryDirectory() as copy:
        archive = subprocess.run(["git", "-C", os.path.join(WORK, "nukitu"), "archive", "5d2c50d", "src", "test"], capture_output=True, check=True).stdout
        subprocess.run(["tar", "-x", "-C", copy], input=archive, check=True)
        run = subprocess.run([os.path.join(root, "node_modules", ".bin", "tsx"), os.path.join(root, "packages", "explorer", "src", "cli.ts"), "check", os.path.join(copy, "src")],
                             capture_output=True, text=True)
        pages = os.path.join(copy, "pages")
        built = subprocess.run([os.path.join(root, "node_modules", ".bin", "tsx"), os.path.join(root, "packages", "explorer", "src", "cli.ts"), "build", os.path.join(copy, "src"), pages],
                               capture_output=True, text=True)
        kinds = sorted({re.sub(r"state-\w+", "state-*", name) for name in os.listdir(pages)}) if built.returncode == 0 else []
    print(f"halaman viewer yang dibuat dari salinan itu: {len(kinds)} jenis: {', '.join(kinds)}")
    lines = run.stdout.strip().split("\n")
    print(f"kode keluar={run.returncode}; " + " | ".join(line for line in lines if not re.match(r"(error|warning) ", line)) + run.stderr.strip()[:300])


def front_and_http(trees):
    head("Tahap depan: use case di commit usulan modeler (nukitu@2a43409, 2026-12-04) yang masih ada dengan nama berkas sama di A4")
    names = lambda files: {os.path.basename(p) for p, t in files.items() if p.startswith("src/usecase/") and marker("UseCase").search(t)}
    proposed, final = names(tree(os.path.join(WORK, "nukitu"), "2a43409")), names(trees["A4"])
    print(f"diusulkan={len(proposed)} masih bernama sama={len(proposed & final)} use case di A4={len(final)}")
    head("Sambungan HTTP: yang diimpor A4 dari skeleto-express")
    for line, count in sorted(collections.Counter(l.strip() for p, t in trees["A4"].items() if p.endswith(".ts") for l in t.split("\n") if 'from "skeleto-express"' in l).items()):
        print(f"{count}x {line}")
    print(f"definisi `mount` buatan aplikasi sendiri: {sum(len(re.findall(r'export function mount<', t)) for p, t in trees['A4'].items() if p.startswith('src/controller/'))};"
          f" pemakaian mountActor di controller: {sum(len(re.findall(r'(?<!function )mountActor\(', t)) for p, t in trees['A4'].items() if p.startswith('src/controller/'))}")


def facts(trees):
    head("Fakta lain yang dikutip laporan")
    for label, files in trees.items():
        code = [t for p, t in files.items() if re.search(r"\.tsx?$", p) and not p.startswith(".kerjaan2/")]
        print(f"{label}: komponen (@Config+@Wrapper+@Gateway+@UseCase)={sum(len(marker(k).findall(t)) for t in code for k in ('Config', 'Wrapper', 'Gateway', 'UseCase'))}")
    print("pertama ada di repo Skeleto: " + ", ".join(f"{name}={git(SKELETO[0], 'log', '--reverse', '--format=%as', '--diff-filter=A', SKELETO[1], '--', f'*{path}').split()[0]}"
          for name, path in [("check", "explorer/src/check.ts"), ("viewer", "explorer/src/build.ts"), ("affected", "explorer/src/affected.ts"), ("tes langsung", "explorer/src/reporter.ts")]))
    board = git(SKELETO[0], "ls-tree", "-r", "--name-only", SKELETO[1], ".kerjaan2").split("\n")
    slow = [p for p in board for ticket in ("261205044201", "261208050301", "261208053701") if ticket in p and p.endswith(".md")]
    print(f"tiket viewer lambat atau kehabisan memori (dipilih tangan): {len(slow)}: " + "; ".join(os.path.basename(p)[:-3] for p in slow))
    print("tiket ditunda soal container baru: " + "; ".join(os.path.basename(p)[:-3] for p in board if "261206201002" in p and p.endswith(".md")))
    app = os.path.join(WORK, "nukitu")
    package = json.loads(trees["A4"]["package.json"])
    print(f"versi inti: dipasang di A4={package['dependencies']['skeleto']} repo Skeleto={json.loads(SKEL['package.json'])['version']}")
    print(f"commit di riwayat A4 yang pernah menambah atau membuang 'skeleto-explorer/reporter' di package.json: {len(git(app, 'log', '--format=%h', '-Sskeleto-explorer/reporter', '5d2c50d', '--', 'package.json').split())}")
    for path, needle in [("CLAUDE.md", "freshApp"), (".kerjaan2/lessons.md", "createApp()"), (".kerjaan2/lessons.md", "rollback"), (".kerjaan2/lessons.md", "check bersih"), ("src/controller/http.ts", "skeleto-express untuk")]:
        print(f"A4 {path}: baris yang memuat '{needle}': {sum(needle in line for line in trees['A4'][path].split(chr(10)))}")


# ---------------------------------------------------------------- tickets and reviews

def tickets(files):
    return {p: t for p, t in files.items() if p.startswith(".kerjaan2/") and p.endswith(".md") and re.search(r"/\d{12} ", p)}


def review_rounds(text):
    """(round header, lines) of the Review section of one ticket."""
    m = re.search(r"(?ms)^## Review\n(.*?)(?=^## |\Z)", text)
    rounds = []
    for line in (m[1].split("\n") if m else []):
        if re.match(r"- \d{4}-\d\d-\d\d ", line):
            rounds.append((line, []))
        elif rounds:
            rounds[-1][1].append(line)
    return rounds


def sent_back(header):
    return bool(re.search(r"sent back|dikembalikan|ditolak|reject", header, re.I))


def section(text, name):
    m = re.search(rf"(?ms)^## {name}\n(.*?)(?=^## |\Z)", text)
    return m[1] if m else ""


def review_records(trees):
    """Every written review: the Review (all rounds, passed or not) and Follow-ups sections of each ticket, and the review
    reports kept as documents. (label, source, text)."""
    for label, files in trees.items():
        for path, text in sorted(tickets(files).items()):
            yield label, os.path.basename(path)[:12], section(text, "Review") + "\n" + section(text, "Follow-ups")
        for path, text in sorted(files.items()):
            if path.endswith(".md") and path.startswith(("arsip/", "docs/")) and re.match(r"(TINJAUAN|AUDIT|LAPORAN|SINKRON)", os.path.basename(path)):
                yield label, os.path.basename(path)[:-3], text


def candidates(trees):
    """Every line of a review record that names a rule. Nothing is filtered: each (source, rule) pair is judged by hand."""
    return [(label, source, code, line.strip()) for label, source, text in review_records(trees) for line in text.split("\n")
            for code in sorted({f"{a}-{b}" for a, b in RULE.findall(line)})]


def reviews(trees):
    head("Putusan review di papan tiket aplikasi (bagian '## Review' tiket, commit yang dipatok)")
    every_round, every_back, every_naming = 0, 0, 0
    for label, files in trees.items():
        rounds = [h for t in tickets(files).values() for h, _ in review_rounds(t)]
        back = sum(sent_back(h) for h in rounds)
        naming = sum(sent_back(h) and bool(RULE.search("\n".join(lines))) for t in tickets(files).values() for h, lines in review_rounds(t))
        every_round, every_back, every_naming = every_round + len(rounds), every_back + back, every_naming + naming
        print(f"{label}: tiket={len(tickets(files))} putaran review={len(rounds)} dikembalikan={back} (di antaranya menyebut nomor aturan di mana pun: {naming})")
    print(f"jumlah: putaran review={every_round} dikembalikan={every_back} menyebut nomor aturan={every_naming}")
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "review_findings.tsv")
    verdicts = {}
    for line in open(path, encoding="utf-8"):
        if line.strip() and not line.startswith("#"):
            label, source, code, kind, note = line.rstrip("\n").split("\t")
            verdicts[(label, source, code)] = (kind, note)
    every = {(label, source, code) for label, source, code, _ in candidates(trees)}
    head("Catatan review yang dinilai tangan (audit/review_findings.tsv): tiket (Review semua putaran, Follow-ups) dan laporan tinjauan di arsip/ dan docs/")
    documents = sorted({(label, source) for label, source, _ in every if not source.isdigit()})
    print(f"pasangan sumber-aturan={len(every)} sudah dinilai={len(every & set(verdicts))} belum dinilai={sorted(every - set(verdicts))} dinilai tetapi tidak ada={sorted(set(verdicts) - every)}")
    print("laporan tinjauan yang menyebut aturan (aturan yang dinyatakan tidak dipenuhi): " + ", ".join(
        f"{label}:{source} ({sum(key[:2] == (label, source) and kind == 'langgar' for key, (kind, _) in verdicts.items())})" for label, source in documents))
    caught = collections.defaultdict(list)
    for key, (kind, _) in sorted(verdicts.items()):
        if key in every and kind == "langgar":
            caught[key[2]].append(f"{key[0]}:{key[1]}")
    head("Aturan yang menangkap kesalahan di review")
    for code in sorted(caught):
        print(f"{code}: {len(caught[code])} sumber ({', '.join(caught[code])})")
    return caught


# ---------------------------------------------------------------- transcripts

def transcripts():
    """Every entry of every transcript file up to CUTOFF, once (resumed sessions repeat entries)."""
    seen = set()
    for project in APP_PROJECTS + FRAMEWORK_PROJECTS:
        for path in sorted(glob.glob(os.path.join(PROJECTS, PREFIX + project, "**", "*.jsonl"), recursive=True)):
            with open(path, encoding="utf-8", errors="replace") as handle:
                for line in handle:
                    if '"type":"user"' not in line and '"type":"assistant"' not in line:
                        continue
                    try:
                        entry = json.loads(line)
                    except ValueError:
                        continue
                    if entry.get("type") not in ("user", "assistant") or not isinstance(entry.get("message"), dict):
                        continue
                    if entry.get("timestamp", "9") >= CUTOFF or entry.get("uuid") in seen:
                        continue
                    seen.add(entry.get("uuid"))
                    yield project, path, entry


def blocks(entry):
    content = entry["message"].get("content")
    return [{"type": "text", "text": content}] if isinstance(content, str) else [b for b in (content or []) if isinstance(b, dict)]


def result_text(block):
    content = block.get("content")
    return content if isinstance(content, str) else "\n".join(x.get("text", "") for x in (content or []) if isinstance(x, dict))


def authored(entry, block):
    """Text a person or an agent wrote itself. Loaded text (tool results, skill bodies, attachments, hand-off
    prompts as received, compaction summaries) is not returned."""
    if entry["type"] == "assistant":
        if block.get("type") == "text":
            return "agent", block.get("text", "")
        if block.get("type") == "tool_use":
            given, name = block.get("input") or {}, block.get("name")
            keys = {"SubagentHandback": ["message"], "SendMessage": ["message", "summary"], "Agent": ["prompt"], "AskUserQuestion": ["questions"],
                    "Write": ["content"], "Edit": ["new_string"]}.get(name)
            if keys:
                return "agent", "\n".join(json.dumps(given.get(k), ensure_ascii=False).replace("\\n", "\n") if not isinstance(given.get(k), str) else given[k] for k in keys if given.get(k))
            if name == "Bash" and re.search(r"(?m)(^|[;&|]\s*|\s)(k2 (check|verdict|reject|pass|assume|ask|decide|handoff|manual|learn|new|note|void|followup)|git commit)\b", given.get("command", "")):
                return "agent", given["command"]
        return None
    if entry.get("isMeta") or entry.get("isSidechain") or entry.get("isCompactSummary") or "toolUseResult" in entry or block.get("type") != "text":
        return None
    text = block.get("text", "").strip()
    if not text or text[0] in "<[" or text.startswith("This session is being continued") or len(text) > 6000:
        return None
    return "owner", text


EXPLORER = re.compile(r"(?:skeleto-explorer|packages/explorer/(?:dist/packages/explorer/)?src/cli\.[tj]s|explorer/dist/[\w/]*cli\.js)[\"']?\s+(read|check|build|affected|id)\b")
DOCS = ["docs/README.md", "konsep/entity.md", "konsep/use-case.md", "konsep/gateway.md", "konsep/controller.md", "teknis/action.md", "teknis/wrapper.md", "teknis/config.md",
        "teknis/komponen.md", "teknis/use-case-gateway-bawaan.md", "proses/tahap-depan.md", "proses/pengembangan.md", "proses/utang-teknis.md", "REVIEW_CHECKLIST.md", "SKILL.md"]
PAGES = ["index", "queue", "plan", "entity", "areas", "sequence", "state", "combinations", "rejections", "impact", "component", "complexity"]
FINDING = re.compile(r"(?m)^(error|warning) ([\w./-]+\.ts): (.+)$")
CHECK_GROUPS = [  # message of `check` -> rule it guards
    ("UC-16", r"@Transaction"), ("UC-21", r"a Request and a Response|not declared as plain|not one of the plain"), ("ACT-4", r"ActionHandler"), ("GW-17", r"\bkind\b.*(read|write|effect)|has no \"?kind"),
    ("UC-20", r"// Step:"), ("UTG-3", r"is already used|refers to|points to no"), ("UTG-8", r"is not 6 characters"), ("UTG-1", r"the comment \"|not a marker of the shape|not of the shape"),
    ("UTG-5", r"Planned"), ("KOM-13", r"title"), ("UC-18", r"is never reached|state |member |derivedFrom|phase"), ("UC-17", r"actor"),
    ("ENT-15", r"literal values|value type"), ("KOM-8", r"orphan test|is a test inside"), ("DEV-5", r"area"), ("KOM-14", r"unknown key|is not a known key"),
]


def mine(all_rules):
    cite = {code: collections.defaultdict(set) for code in all_rules}
    raw = collections.Counter()
    files = collections.defaultdict(set)  # project -> transcript files
    span = {}
    touched = set()  # app transcripts that work on application source
    reads = collections.defaultdict(set)
    commands = collections.defaultdict(lambda: [0, set()])
    skills = collections.Counter()
    findings, startup = {}, {}
    bulk = 0
    skill_total = [0]
    asked = {}  # tool_use id -> command, to tell where an error came from
    live = collections.Counter()
    pages_owner = collections.Counter()
    owner_total, owner_build = collections.Counter(), collections.Counter()
    for project, path, entry in transcripts():
        app = project in APP_PROJECTS
        files[project].add(path)
        stamp = entry.get("timestamp", "")
        low, high = span.get(project, (stamp, stamp))
        span[project] = (min(low, stamp), max(high, stamp))
        day = stamp[:10]
        current = app and day >= SINCE
        counted = current or not app  # application sessions count from SINCE, Skeleto sessions in full
        for block in blocks(entry):
            if current:
                for a, b in RULE.findall(json.dumps(block, ensure_ascii=False)):
                    raw[f"{a}-{b}"] += 1
            own = authored(entry, block)
            if own:
                who, text = own
                owner_total[project] += who == "owner"
                walk = listing(text)
                bulk += current and walk
                if current and not walk:
                    for line in text.split("\n"):
                        for a, b in RULE.findall(line):
                            code = f"{a}-{b}"
                            # a line that carries the heading of the rule is a copy of the rule text, not a use of it
                            if code in cite and day >= all_rules[code]["since"] and all_rules[code]["title"] not in line:
                                cite[code][who].add(path)
                if who == "owner" and counted:
                    if re.search(r"(?i)(generate|build|buat).{0,30}explorer|explorer.{0,30}(generate|terbaru|terakhir|terupdate)", text):
                        owner_build[project] += 1
                    for page in PAGES:
                        if re.search(rf"\b{page}\.html", text):
                            pages_owner[(project, page)] += 1
                    if current and re.search(r"(?i)live test|tes langsung|127\.0\.0\.1:\d+.{0,30}tes", text):
                        live["pesan pemilik yang menyebut tes langsung (aplikasi)"] += 1
            if block.get("type") == "tool_use":
                given, name = block.get("input") or {}, block.get("name")
                command = given.get("command", "") if name == "Bash" else ""
                target = given.get("file_path", "") if name == "Read" else command
                if name == "Bash":
                    asked[block.get("id")] = command
                if current and re.search(r"src/(usecase|entity|gateway)", json.dumps(given)):
                    touched.add((project, path))
                if counted and name == "Skill" and "skeleto" in str(given.get("skill")):
                    skills[(project, "skill " + given["skill"].split(":")[-1])] += 1
                    if current:
                        reads["SKILL.md"].add((project, path))
                    if project in APP_PROJECTS and "discovery" not in str(given["skill"]):
                        skill_total[0] += 1
                if counted and name == "Agent" and "modeler" in str(given.get("subagent_type")):
                    skills[(project, "agent modeler")] += 1
                if current and re.search(r"skills/skeleto|Workspace/skeleto|cache/skeleto", target) and (name == "Read" or re.search(r"\b(cat|sed|head|tail|grep|rg|awk)\b", command)):
                    for doc in DOCS:
                        if doc in target:
                            reads[doc].add((project, path))
                if counted and command and not re.match(r"\s*(grep|rg)\b", command):
                    for sub in EXPLORER.findall(command):
                        commands[(project, sub)][0] += 1
                        commands[(project, sub)][1].add(path)
                    if re.search(r"(^|[\s;&|])(sh|bash)\s+\S*skills/skeleto/scripts/install\.sh", command):
                        commands[(project, "install.sh")][0] += 1
                        commands[(project, "install.sh")][1].add(path)
                    if "skeleto-explorer/reporter" in command and re.search(r"--test-reporter", command):
                        commands[(project, "tes dengan reporter langsung")][0] += 1
                        commands[(project, "tes dengan reporter langsung")][1].add(path)
            if block.get("type") == "tool_result" and app:
                text = result_text(block)
                if current and re.search(r"(?m)^\d+ error\(s\), \d+ warning\(s\)", text):
                    # editing files in a throw-away copy and then running `check` is an agent proving the check bites, not a mistake caught
                    ran = asked.get(block.get("tool_use_id"), "")
                    broke = bool(re.search(r"/tmp/|scratchpad|mktemp", ran) and re.search(r"sed -i|perl -\S*i|cat > |>> |writeFileSync|write_text", ran))
                    for severity, where, message in FINDING.findall(text):
                        key = (severity, where, re.sub(r":\d+", "", message))
                        findings[key] = findings.get(key, True) and broke
                for match in re.finditer(r"Skeleto cannot start [^\n]*?, \d+ problem\(s\):((?:\n\s*- [^\n]+)+)", text):
                    for problem in re.findall(r"\n\s*- ([^\n]+)", match[1]):
                        probe = bool(re.search(r"sed -i|perl -\S*i|cat > |/tmp/|scratchpad|probe", asked.get(block.get("tool_use_id"), "")))
                        line = re.sub(r"\S*/Workspace/", "", problem)
                        known = startup.get(line, (day, True))
                        startup[line] = (min(known[0], day), known[1] and probe)
                if current and re.search(r"(?m)^Live tests: http://127\.0\.0\.1:\d+/", text):
                    live["keluaran perintah yang mencetak alamat tes langsung (aplikasi)"] += 1

    head("Transkrip yang dibaca (~/.claude/projects, sampai %sZ, semua tanggal); berkas = sesi utama atau subagent" % CUTOFF)
    for project in APP_PROJECTS + FRAMEWORK_PROJECTS:
        low, high = span.get(project, ("-", "-"))
        print(f"{'aplikasi' if project in APP_PROJECTS else 'framework'} {project}: berkas={len(files[project])} {low[:10]}..{high[:10]} pesan pemilik={owner_total[project]}")
    print(f"jumlah berkas: aplikasi={sum(len(files[p]) for p in APP_PROJECTS)} repo Skeleto={sum(len(files[p]) for p in FRAMEWORK_PROJECTS)}")
    head("Dokumen aturan yang dibuka agent di sesi aplikasi (Read atau cat/sed/grep atas berkas di repo/skill Skeleto; SKILL.md juga lewat tool Skill)")
    apps = ["nukitu-2612031930", "nukitu"]
    base = {a: {t for t in touched if t[0] == a} for a in apps}
    print(f"sejak {SINCE}. penyebut = berkas transkrip yang menyentuh src/usecase|entity|gateway: " + ", ".join(f"{a}={len(base[a])}" for a in apps))
    print("kolom: berapa dari penyebut itu yang membuka dokumennya, per proyek (" + " / ".join(apps) + "), lalu berkas lain yang membukanya")
    for doc in DOCS:
        inside = [len(reads[doc] & base[a]) for a in apps]
        print(f"{inside[0]:>5} / {inside[1]:>4} (+{len(reads[doc] - touched)}) {doc}")
    head(f"Perintah yang dijalankan (pemanggilan tool Bash); jumlah (berkas transkrip berbeda); sesi aplikasi sejak {SINCE}, sesi repo Skeleto semua")
    for (project, sub), (count, who) in sorted(commands.items()):
        print(f"{project} | {sub}: {count} ({len(who)})")
    head(f"Skill dan agent Skeleto yang dipanggil (sesi aplikasi sejak {SINCE})")
    for key, count in sorted(skills.items()):
        print(f"{key[0]} | {key[1]}: {count}")
    print(f"skill skeleto di sesi aplikasi, jumlah: {skill_total[0]}")
    head(f"Pesan pemilik tentang viewer (sesi aplikasi sejak {SINCE}, sesi repo Skeleto semua)")
    for project, count in sorted(owner_build.items()):
        print(f"{project}: minta explorer dibuat/diperbarui: {count} pesan")
    print(f"jumlah minta explorer: {sum(owner_build.values())}, di sesi aplikasi: {sum(owner_build[p] for p in APP_PROJECTS)}")
    for (project, page), count in sorted(pages_owner.items()):
        print(f"{project}: menyebut {page}.html: {count} pesan")
    head("Tampilan tes langsung")
    for key in ["keluaran perintah yang mencetak alamat tes langsung (aplikasi)", "pesan pemilik yang menyebut tes langsung (aplikasi)"]:
        print(f"{key}: {live[key]}")
    head(f"Temuan `check` yang muncul di sesi aplikasi sejak {SINCE} (baris berbeda: berkas + pesan; bisa berulang antar-keadaan kode)")
    grouped, sabotage = collections.Counter(), collections.Counter()
    for (severity, where, message), broke in findings.items():
        group = next((name for name, pattern in CHECK_GROUPS if re.search(pattern, message)), "lain-lain")
        (sabotage if broke else grouped)[(severity, group)] += 1
    for (severity, group), count in sorted(grouped.items(), key=lambda g: (g[0][0], -g[1], g[0][1])):
        print(f"{severity} {group}: {count}")
    for severity in ("error", "warning"):
        print(f"jumlah {severity} dari kerja biasa: {sum(c for (v, _), c in grouped.items() if v == severity)};"
              f" hanya muncul dari perintah yang menyunting salinan sementara (tidak dihitung): {sum(c for (v, _), c in sabotage.items() if v == severity)}")
    checked = collections.Counter()
    for (severity, group), count in grouped.items():
        checked[group] += count
    head("Masalah startup Skeleto yang muncul di sesi aplikasi (baris berbeda), semua tanggal: pagarnya ada sejak 2026-11-16")
    for problem, (day, probe) in sorted(startup.items(), key=lambda p: p[1]):
        print(f"{day} [{'perintahnya menyunting/menyalin berkas uji' if probe else 'dari kerja biasa'}] {problem[:200]}")
    print(f"jumlah: {len(startup)} baris, dari perintah yang menyunting/menyalin berkas uji: {sum(probe for _, probe in startup.values())}")
    print(f"\nblok tulisan yang menyebut lebih dari {BULK} aturan sekaligus (tidak dihitung sebagai kutipan): {bulk}")
    return cite, raw, checked


def rule_table(all_rules, trees, cite, raw, checked, caught, seen):
    head("Aturan bernomor, satu per satu (aplikasi A3 dan A4 saja, sejak 2026-11-23 atau sejak aturannya ada)")
    print("kode | tingkat | pemeriksa | sejak | kata | kode-app | tiket | agent | pemilik | review-tangkap | check-muncul | bentuk-di-kode | mentah | status | judul")
    summary = collections.defaultdict(list)
    for code in sorted(all_rules, key=lambda c: (c.split("-")[0], int(c.split("-")[1]))):
        rule = all_rules[code]
        later = [trees["A3"], trees["A4"]]  # A1 and A2 ended before the numbered rules existed
        in_code = sum(len(re.findall(rf"\b{code}\b", line)) for files in later for p, t in files.items()
                      if not p.startswith(".kerjaan2/") and not listing(t) for line in t.split("\n") if rule["title"] not in line)
        in_tickets = sum(uses(code, rule["title"], t) for files in later for t in tickets(files).values())
        agent, owner = len(cite[code]["agent"]), len(cite[code]["owner"])
        shape = seen.get(code, "-")
        # ENT-4, UC-14 and UTG-1 are the shape rows that fall short: each shortfall is a line or file that does not follow the rule
        broken = shape == "sebagian" and code in ("ENT-4", "UC-14", "UTG-1")
        status = ("menangkap" if code in caught or checked[code] else "dilanggar" if broken else "dikutip" if in_code or in_tickets or agent or owner
                  else "hanya terlihat di kode" if shape != "-" else "tanpa jejak")
        summary[status].append(code)
        print(f"{code} | {rule['level']} | {rule.get('checker', '?')} | {rule['since']} | {rule['words']} | {in_code} | {in_tickets} | {agent} | {owner} | {len(caught.get(code, []))} | {checked[code]} | {shape} | {raw[code]} | {status} | {rule['title']}")
    head("Ringkasan aturan")
    print(f"jumlah aturan: {len(all_rules)}")
    for status in ("menangkap", "dilanggar", "dikutip", "hanya terlihat di kode", "tanpa jejak"):
        codes = summary[status]
        print(f"{status}: {len(codes)} aturan, {sum(all_rules[c]['words'] for c in codes)} kata: {', '.join(codes)}")
    print("pemeriksa:", dict(sorted(collections.Counter(r.get("checker", "?") for r in all_rules.values()).items())))


def main():
    trees = {label: tree(os.path.join(WORK, folder), commit) for label, folder, commit, _ in APPS}
    if "--candidates" in sys.argv:
        for label, ticket, code, line in candidates(trees):
            print(f"{label}\t{ticket}\t{code}\t{line[:600]}")
        return
    all_rules = rules()
    costs()
    applications(trees)
    seen = shapes(trees)
    check_now()
    facts(trees)
    front_and_http(trees)
    caught = reviews(trees)
    cite, raw, checked = mine(all_rules)
    rule_table(all_rules, trees, cite, raw, checked, caught, seen)


main()
