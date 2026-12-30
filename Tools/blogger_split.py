import argparse
from bisect import bisect_right
from pathlib import Path
import re
import sys

TAG_NAME_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_:.-]*")
ATTR_RE = re.compile(r'([A-Za-z_:][A-Za-z0-9_:.-]*)\s*=\s*(?:"([^"]*)"|' + r"'([^']*)')")
RAW_TAGS = {"script", "style", "b:skin", "b:template-skin"}
SPLIT_HIERARCHY = {
    "b:section": ["b:widget"],
    "b:widget": ["b:includable"],
    "b:defaultmarkups": ["b:defaultmarkup"],
}


def build_line_starts(text):
    starts = [0]
    pos = text.find("\n")
    while pos != -1:
        starts.append(pos + 1)
        pos = text.find("\n", pos + 1)
    return starts


def offset_to_line(line_starts, offset):
    return bisect_right(line_starts, max(0, offset))


def line_range(line_starts, start, end):
    s_line = offset_to_line(line_starts, start)
    e_line = offset_to_line(line_starts, max(start, end - 1))
    return s_line, e_line


def sanitize_name(value, fallback):
    cleaned = re.sub(r"[^A-Za-z0-9_-]+", "_", value.strip()).strip("_").lower()
    return cleaned[:36] if cleaned else fallback


def safe_comment(label):
    return label.replace("--", "-")


def find_tag_end(text, start, limit):
    i = start
    quote = None
    while i < limit:
        ch = text[i]
        if quote:
            if ch == quote:
                quote = None
        else:
            if ch == '"' or ch == "'":
                quote = ch
            elif ch == ">":
                return i
        i += 1
    return -1


def parse_attrs(open_tag):
    attrs = {}
    for m in ATTR_RE.finditer(open_tag):
        key = m.group(1).lower()
        val = m.group(2) if m.group(2) is not None else m.group(3)
        attrs[key] = val
    return attrs


def find_close_start(text, tag, open_end, end):
    tail_start = max(open_end, end - len(tag) - 64)
    m = re.search(r"</\s*" + re.escape(tag) + r"\s*>$", text[tail_start:end], re.IGNORECASE)
    if m:
        return tail_start + m.start()
    return end


def is_empty_element(text, el):
    close_start = find_close_start(text, el["tag"], el["open_end"], el["end"])
    return text[el["open_end"]:close_start].strip() == ""


def make_element_label(el):
    tag = el["tag"]
    attrs = el["attrs"]
    if attrs.get("id"):
        return f"{tag} id={attrs['id']}"
    if attrs.get("name"):
        return f"{tag} name={attrs['name']}"
    if attrs.get("type"):
        return f"{tag} type={attrs['type']}"
    if attrs.get("class"):
        return f"{tag} class={attrs['class'][:24]}"
    return tag


def find_top_level_elements(text, start, end, target_tags):
    targets = {t.lower() for t in target_tags}
    elements = []
    i = start
    active = None
    active_start = 0
    active_open_end = 0
    depth = 0

    while i < end:
        lt = text.find("<", i, end)
        if lt == -1:
            break
        if text.startswith("<![CDATA[", lt):
            cd_end = text.find("]]>", lt + 9, end)
            i = end if cd_end == -1 else cd_end + 3
            continue
        if active in RAW_TAGS:
            probe_end = min(end, lt + len(active) + 24)
            m_close = re.match(r"</\s*" + re.escape(active) + r"\s*>", text[lt:probe_end], re.IGNORECASE)
            if m_close:
                close_end = lt + m_close.end()
                elements.append({
                    "tag": active,
                    "start": active_start,
                    "open_end": active_open_end,
                    "end": close_end,
                    "attrs": parse_attrs(text[active_start:active_open_end]),
                })
                active = None
                depth = 0
                i = close_end
            else:
                i = lt + 1
            continue
        if text.startswith("<!--", lt):
            cm_end = text.find("-->", lt + 4, end)
            i = end if cm_end == -1 else cm_end + 3
            continue
        if text.startswith("<?", lt):
            pi_end = text.find("?>", lt + 2, end)
            i = end if pi_end == -1 else pi_end + 2
            continue
        if text.startswith("<!", lt):
            gt = find_tag_end(text, lt + 2, end)
            i = end if gt == -1 else gt + 1
            continue

        is_close = lt + 1 < end and text[lt + 1] == "/"
        name_pos = lt + 2 if is_close else lt + 1
        m_name = TAG_NAME_RE.match(text, name_pos, end)
        if not m_name:
            i = lt + 1
            continue
        tag_name = m_name.group(0).lower()
        gt = find_tag_end(text, m_name.end(), end)
        if gt == -1:
            break
        is_self = (not is_close) and text[m_name.end():gt].rstrip().endswith("/")

        if active is None:
            if (not is_close) and (not is_self) and tag_name in targets:
                active = tag_name
                active_start = lt
                active_open_end = gt + 1
                depth = 1
        else:
            if tag_name == active:
                if is_close:
                    depth -= 1
                    if depth == 0:
                        elements.append({
                            "tag": active,
                            "start": active_start,
                            "open_end": active_open_end,
                            "end": gt + 1,
                            "attrs": parse_attrs(text[active_start:active_open_end]),
                        })
                        active = None
                elif not is_self:
                    depth += 1
        i = gt + 1
    return elements


def split_by_lines(content, start_line, max_chars, max_lines, label, el_key=None):
    lines = content.splitlines(keepends=True)
    if not lines:
        return []
    chunks = []
    buf = []
    buf_chars = 0
    buf_start_line = start_line
    current_line = start_line

    for line in lines:
        if len(line) > max_chars:
            if buf:
                chunks.append({
                    "label": label,
                    "content": "".join(buf),
                    "start_line": buf_start_line,
                    "end_line": current_line - 1,
                    "el_key": el_key,
                })
                buf = []
                buf_chars = 0
            for pos in range(0, len(line), max_chars):
                chunks.append({
                    "label": label,
                    "content": line[pos:pos + max_chars],
                    "start_line": current_line,
                    "end_line": current_line,
                    "el_key": el_key,
                })
            current_line += 1
            buf_start_line = current_line
            continue

        if buf and (buf_chars + len(line) > max_chars or len(buf) >= max_lines):
            chunks.append({
                "label": label,
                "content": "".join(buf),
                "start_line": buf_start_line,
                "end_line": current_line - 1,
                "el_key": el_key,
            })
            buf = []
            buf_chars = 0
            buf_start_line = current_line

        buf.append(line)
        buf_chars += len(line)
        current_line += 1

    if buf:
        chunks.append({
            "label": label,
            "content": "".join(buf),
            "start_line": buf_start_line,
            "end_line": current_line - 1,
            "el_key": el_key,
        })
    return chunks


def split_element_smart(text, el, line_starts, max_chars, max_lines, prefix="", root_key=None):
    el_key = root_key if root_key is not None else (el["start"], el["end"])
    raw = text[el["start"]:el["end"]]
    s_line, e_line = line_range(line_starts, el["start"], el["end"])
    total_lines = e_line - s_line + 1
    label = f"{prefix} / {make_element_label(el)}" if prefix else make_element_label(el)

    if len(raw) <= max_chars and total_lines <= max_lines:
        return [{
            "label": label,
            "content": raw,
            "start_line": s_line,
            "end_line": e_line,
            "el_key": el_key,
        }]

    child_tags = SPLIT_HIERARCHY.get(el["tag"])
    if child_tags:
        close_start = find_close_start(text, el["tag"], el["open_end"], el["end"])
        children = find_top_level_elements(text, el["open_end"], close_start, child_tags)
        if children:
            parts = []
            head_part = text[el["start"]:children[0]["start"]]
            if head_part.strip():
                hs, he = line_range(line_starts, el["start"], children[0]["start"])
                parts.append({
                    "label": f"{label} (pembuka)",
                    "content": head_part,
                    "start_line": hs,
                    "end_line": he,
                    "el_key": el_key,
                })
            prev_end = children[0]["start"]
            for ch in children:
                gap = text[prev_end:ch["start"]]
                if gap.strip() and prev_end != children[0]["start"]:
                    gs, ge = line_range(line_starts, prev_end, ch["start"])
                    parts.append({
                        "label": f"{label} (jeda)",
                        "content": gap,
                        "start_line": gs,
                        "end_line": ge,
                        "el_key": el_key,
                    })
                parts.extend(split_element_smart(text, ch, line_starts, max_chars, max_lines, label, el_key))
                prev_end = ch["end"]
            tail_part = text[children[-1]["end"]:el["end"]]
            if tail_part.strip():
                ts, te = line_range(line_starts, children[-1]["end"], el["end"])
                parts.append({
                    "label": f"{label} (penutup)",
                    "content": tail_part,
                    "start_line": ts,
                    "end_line": te,
                    "el_key": el_key,
                })
            return parts

    return split_by_lines(raw, s_line, max_chars, max_lines, label, el_key)


def pack_chunks(chunks, max_chars, max_lines):
    groups = []
    current = []
    cur_chars = 0
    cur_lines = 0
    for chunk in chunks:
        c_len = len(chunk["content"])
        c_lines = max(1, chunk["content"].count("\n") + (0 if chunk["content"].endswith("\n") else 1))
        if current and (cur_chars + c_len > max_chars or cur_lines + c_lines > max_lines):
            groups.append(current)
            current = []
            cur_chars = 0
            cur_lines = 0
        current.append(chunk)
        cur_chars += c_len
        cur_lines += c_lines
    if current:
        groups.append(current)
    return groups


def make_slugs(groups, default_slug, section_id_map=None):
    section_id_map = section_id_map or {}
    raw_slugs = []
    for group in groups:
        keys = {c.get("el_key") for c in group if c.get("el_key") in section_id_map}
        if len(keys) == 1:
            sec_id = section_id_map[next(iter(keys))]
            raw_slugs.append(f"section_{sanitize_name(sec_id, 'item')}")
        else:
            raw_slugs.append(default_slug)

    totals = {}
    for slug in raw_slugs:
        totals[slug] = totals.get(slug, 0) + 1

    seen = {}
    final_slugs = []
    for slug in raw_slugs:
        if totals[slug] > 1:
            seen[slug] = seen.get(slug, 0) + 1
            final_slugs.append(f"{slug}_p{seen[slug]}")
        else:
            final_slugs.append(slug)
    return final_slugs


def format_group_content(group, add_markers=True):
    if not add_markers:
        return "".join(c["content"] for c in group)
    blocks = []
    for c in group:
        tag_info = safe_comment(f"{c['label']} (L{c['start_line']}-L{c['end_line']})")
        body = c["content"]
        if not body.endswith("\n"):
            body += "\n"
        blocks.append(f"<!-- BAGIAN: {tag_info} -->\n{body}")
    return "\n".join(blocks)


def register_groups(groups, slugs, start_idx, el_to_files, category, add_markers=True):
    records = []
    idx = start_idx
    for group, slug in zip(groups, slugs):
        filename = f"{idx:02d}_{slug}.xml"
        for chunk in group:
            key = chunk.get("el_key")
            if key is not None:
                mapped = el_to_files.setdefault(key, [])
                if filename not in mapped:
                    mapped.append(filename)
        content = format_group_content(group, add_markers)
        records.append({
            "filename": filename,
            "category": category,
            "content": content,
            "orig_range": f"L{group[0]['start_line']}-L{group[-1]['end_line']}",
            "labels": list(dict.fromkeys(c["label"] for c in group)),
        })
        idx += 1
    return records, idx


def replace_with_pointers(text, start, end, elements, el_to_files, line_starts):
    parts = []
    cursor = start
    for el in elements:
        parts.append(text[cursor:el["start"]])
        s_line, e_line = line_range(line_starts, el["start"], el["end"])
        label = safe_comment(make_element_label(el))
        files = el_to_files.get((el["start"], el["end"]), ["?"])
        files_str = ", ".join(files)
        size = el["end"] - el["start"]
        parts.append(f"<!-- dipindah ke: {files_str} [{label}, L{s_line}-L{e_line}, {size} char] -->")
        cursor = el["end"]
    parts.append(text[cursor:end])
    return "".join(parts)


def build_section_map(text, body_el, line_starts):
    lines = ["Peta Struktur Body (b:section -> b:widget -> b:includable):"]
    body_close = find_close_start(text, "body", body_el["open_end"], body_el["end"])
    sections = find_top_level_elements(text, body_el["open_end"], body_close, {"b:section"})
    if not sections:
        lines.append("- Tidak ditemukan elemen b:section.")
        return lines
    for sec in sections:
        s_l, e_l = line_range(line_starts, sec["start"], sec["end"])
        sec_id = sec["attrs"].get("id", "-")
        sec_cls = sec["attrs"].get("class", "-")
        lines.append(f"- b:section id={sec_id} class={sec_cls} (L{s_l}-L{e_l}, {sec['end'] - sec['start']} char)")
        sec_close = find_close_start(text, "b:section", sec["open_end"], sec["end"])
        widgets = find_top_level_elements(text, sec["open_end"], sec_close, {"b:widget"})
        for w in widgets:
            ws_l, we_l = line_range(line_starts, w["start"], w["end"])
            w_id = w["attrs"].get("id", "-")
            w_type = w["attrs"].get("type", "-")
            w_title = w["attrs"].get("title", "-")
            lines.append(f"  - b:widget id={w_id} type={w_type} title={w_title} (L{ws_l}-L{we_l}, {w['end'] - w['start']} char)")
            w_close = find_close_start(text, "b:widget", w["open_end"], w["end"])
            incs = find_top_level_elements(text, w["open_end"], w_close, {"b:includable"})
            if incs:
                inc_ids = [inc["attrs"].get("id", "?") for inc in incs]
                lines.append(f"    includable: {', '.join(inc_ids)}")
    return lines


def chunks_from_elements(text, elements, line_starts, max_chars, max_lines):
    chunks = []
    for el in elements:
        chunks.extend(split_element_smart(text, el, line_starts, max_chars, max_lines))
    return chunks


def split_theme(input_path, out_dir, max_chars, max_lines):
    text = input_path.read_text(encoding="utf-8-sig")
    line_starts = build_line_starts(text)
    total_lines = offset_to_line(line_starts, max(0, len(text) - 1))
    out_dir.mkdir(parents=True, exist_ok=True)

    head_list = find_top_level_elements(text, 0, len(text), {"head"})
    body_list = find_top_level_elements(text, 0, len(text), {"body"})
    head_el = head_list[0] if head_list else None
    body_el = body_list[0] if body_list else None

    records = []
    section_map_lines = []

    if head_el is None or body_el is None or head_el["end"] > body_el["start"]:
        fallback_chunks = split_by_lines(text, 1, max_chars, max_lines, input_path.name)
        fallback_groups = pack_chunks(fallback_chunks, max_chars, max_lines)
        fallback_slugs = make_slugs(fallback_groups, "tema_bagian")
        records, _ = register_groups(fallback_groups, fallback_slugs, 1, {}, "tema", add_markers=False)
        section_map_lines.append("Struktur head/body standar tidak terdeteksi, pemecahan dilakukan per baris.")
    else:
        head_close = find_close_start(text, "head", head_el["open_end"], head_el["end"])
        head_found = find_top_level_elements(
            text,
            head_el["open_end"],
            head_close,
            {"b:skin", "b:template-skin", "style", "script"},
        )
        skin_els = []
        head_asset_els = []
        head_extracted = []
        for el in head_found:
            if el["tag"] in ("b:skin", "b:template-skin"):
                if not is_empty_element(text, el):
                    skin_els.append(el)
                    head_extracted.append(el)
            elif not is_empty_element(text, el):
                head_asset_els.append(el)
                head_extracted.append(el)

        skin_groups = pack_chunks(chunks_from_elements(text, skin_els, line_starts, max_chars, max_lines), max_chars, max_lines)
        head_asset_groups = pack_chunks(chunks_from_elements(text, head_asset_els, line_starts, max_chars, max_lines), max_chars, max_lines)
        skin_slugs = make_slugs(skin_groups, "head_skin")
        head_asset_slugs = make_slugs(head_asset_groups, "head_style_script")

        head_offset = 2
        for _ in range(3):
            head_map = {}
            skin_records, cur_idx = register_groups(skin_groups, skin_slugs, head_offset, head_map, "head_skin")
            asset_records, cur_idx = register_groups(head_asset_groups, head_asset_slugs, cur_idx, head_map, "head_assets")
            head_meta_text = replace_with_pointers(text, 0, head_el["end"], head_extracted, head_map, line_starts)
            head_meta_chunks = split_by_lines(head_meta_text, 1, max_chars, max_lines, "head_meta")
            head_meta_groups = pack_chunks(head_meta_chunks, max_chars, max_lines)
            new_offset = 1 + len(head_meta_groups)
            if new_offset == head_offset:
                break
            head_offset = new_offset

        head_meta_slugs = make_slugs(head_meta_groups, "head_meta")
        meta_records, _ = register_groups(
            head_meta_groups,
            head_meta_slugs,
            1,
            {},
            "head_meta",
            add_markers=len(head_meta_groups) > 1,
        )
        head_orig_end = offset_to_line(line_starts, max(0, head_el["end"] - 1))
        for rec in meta_records:
            rec["orig_range"] = f"L1-L{head_orig_end} (kerangka)"
        records.extend(meta_records)
        records.extend(skin_records)
        records.extend(asset_records)
        next_idx = cur_idx

        between_markups = find_top_level_elements(
            text,
            head_el["end"],
            body_el["start"],
            {"b:defaultmarkups", "b:defaultmarkup"},
        )
        body_close = find_close_start(text, "body", body_el["open_end"], body_el["end"])
        body_found = find_top_level_elements(
            text,
            body_el["open_end"],
            body_close,
            {"b:section", "b:defaultmarkups", "b:defaultmarkup", "script", "style"},
        )

        section_els = []
        markup_els = list(between_markups)
        body_asset_els = []
        body_extracted = list(between_markups)
        section_id_map = {}

        for el in body_found:
            if el["tag"] == "b:section":
                if not is_empty_element(text, el):
                    section_els.append(el)
                    body_extracted.append(el)
                    section_id_map[(el["start"], el["end"])] = el["attrs"].get("id", "section")
            elif el["tag"] in ("b:defaultmarkups", "b:defaultmarkup"):
                if not is_empty_element(text, el):
                    markup_els.append(el)
                    body_extracted.append(el)
            elif not is_empty_element(text, el):
                body_asset_els.append(el)
                body_extracted.append(el)

        body_extracted.sort(key=lambda e: e["start"])
        markup_els.sort(key=lambda e: e["start"])

        section_groups = pack_chunks(chunks_from_elements(text, section_els, line_starts, max_chars, max_lines), max_chars, max_lines)
        markup_groups = pack_chunks(chunks_from_elements(text, markup_els, line_starts, max_chars, max_lines), max_chars, max_lines)
        body_asset_groups = pack_chunks(chunks_from_elements(text, body_asset_els, line_starts, max_chars, max_lines), max_chars, max_lines)

        section_slugs = make_slugs(section_groups, "body_sections", section_id_map)
        markup_slugs = make_slugs(markup_groups, "defaultmarkups")
        body_asset_slugs = make_slugs(body_asset_groups, "body_scripts")

        body_orig_start = offset_to_line(line_starts, head_el["end"])
        body_offset = next_idx + 1
        for _ in range(3):
            body_map = {}
            sec_records, cur_idx = register_groups(section_groups, section_slugs, body_offset, body_map, "body_sections")
            mk_records, cur_idx = register_groups(markup_groups, markup_slugs, cur_idx, body_map, "defaultmarkups")
            ba_records, cur_idx = register_groups(body_asset_groups, body_asset_slugs, cur_idx, body_map, "body_scripts")
            kerangka_text = replace_with_pointers(text, head_el["end"], len(text), body_extracted, body_map, line_starts)
            kerangka_chunks = split_by_lines(kerangka_text, body_orig_start, max_chars, max_lines, "body_kerangka")
            kerangka_groups = pack_chunks(kerangka_chunks, max_chars, max_lines)
            new_offset = next_idx + len(kerangka_groups)
            if new_offset == body_offset:
                break
            body_offset = new_offset

        kerangka_slugs = make_slugs(kerangka_groups, "body_kerangka")
        kerangka_records, _ = register_groups(
            kerangka_groups,
            kerangka_slugs,
            next_idx,
            {},
            "body_kerangka",
            add_markers=len(kerangka_groups) > 1,
        )
        for rec in kerangka_records:
            rec["orig_range"] = f"L{body_orig_start}-L{total_lines} (kerangka)"
        records.extend(kerangka_records)
        records.extend(sec_records)
        records.extend(mk_records)
        records.extend(ba_records)

        section_map_lines = build_section_map(text, body_el, line_starts)

    manifest_lines = [
        "RINGKASAN PEMECAHAN TEMA BLOGGER",
        f"File asal      : {input_path.name}",
        f"Ukuran asal    : {len(text)} karakter, {total_lines} baris",
        f"Batas per fase : {max_chars} karakter / {max_lines} baris",
        f"Total file fase: {len(records)}",
        "",
        "Daftar Fase:",
    ]
    for rec in records:
        out_path = out_dir / rec["filename"]
        out_path.write_text(rec["content"], encoding="utf-8")
        c_count = len(rec["content"])
        l_count = max(1, rec["content"].count("\n") + (0 if rec["content"].endswith("\n") else 1))
        label_info = "; ".join(rec["labels"])
        manifest_lines.append(
            f"- {rec['filename']} [{rec['category']}] | {c_count} char | {l_count} baris | asal {rec['orig_range']}"
        )
        if label_info:
            manifest_lines.append(f"  isi: {label_info}")

    manifest_lines.append("")
    manifest_lines.extend(section_map_lines)
    manifest_path = out_dir / "00_ringkasan_struktur.txt"
    manifest_path.write_text("\n".join(manifest_lines) + "\n", encoding="utf-8")

    return manifest_path, records


def choose_input_file(cli_path):
    if cli_path:
        path = Path(cli_path).expanduser()
        if not path.is_file():
            print(f"--> File tidak ditemukan: {path}")
            sys.exit(1)
        return path

    xml_files = sorted(Path.cwd().glob("*.xml"))
    if len(xml_files) == 1:
        print(f"--> File XML ditemukan otomatis: {xml_files[0].name}")
        return xml_files[0]
    if len(xml_files) > 1:
        print("--> Pilih file XML tema Blogger:")
        for idx, f in enumerate(xml_files, 1):
            print(f"--> {idx}. {f.name}")
        raw = input("--> Nomor atau path file XML: ").strip()
        if raw.isdigit() and 1 <= int(raw) <= len(xml_files):
            return xml_files[int(raw) - 1]
        path = Path(raw).expanduser()
        if not path.is_file():
            print(f"--> File tidak ditemukan: {path}")
            sys.exit(1)
        return path

    raw = input("--> Masukkan path file XML tema Blogger: ").strip()
    path = Path(raw).expanduser()
    if not path.is_file():
        print(f"--> File tidak ditemukan: {path}")
        sys.exit(1)
    return path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("xml_file", nargs="?", default=None)
    parser.add_argument("--out", default=None)
    parser.add_argument("--max-chars", type=int, default=40000)
    parser.add_argument("--max-lines", type=int, default=1200)
    args = parser.parse_args()

    input_path = choose_input_file(args.xml_file)
    out_dir = Path(args.out).expanduser() if args.out else input_path.parent / f"{input_path.stem}_fase"
    manifest_path, records = split_theme(input_path, out_dir, args.max_chars, args.max_lines)

    print(f"--> Selesai memecah: {input_path.name}")
    print(f"--> Folder output  : {out_dir}")
    print(f"--> Ringkasan      : {manifest_path.name}")
    for rec in records:
        print(f"-->   {rec['filename']} ({len(rec['content'])} char)")


if __name__ == "__main__":
    main()
