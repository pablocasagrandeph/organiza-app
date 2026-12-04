import json
import re
import sys
import urllib.request
from datetime import date, datetime, timezone

from bs4 import BeautifulSoup

URL = "https://www.ufrgs.br/prae/cardapio-restaurante-universitario/"


def baixar(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", errors="replace")


def data_completa(ddmm, hoje):
    d, m = (int(x) for x in ddmm.split("/"))
    ano = hoje.year
    if hoje.month == 12 and m == 1:
        ano += 1
    elif hoje.month == 1 and m == 12:
        ano -= 1
    return date(ano, m, d).isoformat()


def ler(html, hoje=None):
    hoje = hoje or date.today()
    s = BeautifulSoup(html, "html.parser")
    rus = []
    for h5 in s.find_all("h5"):
        nome = h5.get_text(" ", strip=True)
        m = re.match(r"(RU\s*\d+(?:\s*Anexo)?)", nome, re.I)
        if not m:
            continue
        bloco = h5.find_parent("div", class_="border")
        if bloco is None:
            continue
        endereco_tag = h5.find_next_sibling("p")
        ru = {
            "id": re.sub(r"\s+", "", m.group(1)).upper(),
            "nome": nome,
            "endereco": endereco_tag.get_text(" ", strip=True) if endereco_tag else "",
            "dias": {},
        }
        for item in bloco.select(".accordion-item"):
            botao = item.select_one(".accordion-button")
            tabela = item.find("table")
            if not botao or not tabela:
                continue
            titulo = botao.get_text(" ", strip=True)
            refeicao = "almoco" if titulo.lower().startswith("almo") else "janta"
            horario = re.search(r"(\d{1,2}:\d{2}).*?(\d{1,2}:\d{2})", titulo)
            horario = f"{horario.group(1)}–{horario.group(2)}" if horario else ""
            datas = []
            for th in tabela.select("thead th"):
                dm = re.search(r"(\d{1,2}/\d{1,2})", th.get_text(" ", strip=True))
                datas.append(data_completa(dm.group(1), hoje) if dm else None)
            for tr in tabela.select("tbody tr"):
                for i, td in enumerate(tr.find_all("td")):
                    if i >= len(datas) or not datas[i]:
                        continue
                    prato = re.sub(r"\s+", " ", td.get_text(" ", strip=True))
                    if not prato:
                        continue
                    dia = ru["dias"].setdefault(datas[i], {})
                    ref = dia.setdefault(refeicao, {"horario": horario, "pratos": []})
                    ref["pratos"].append(prato)
        if ru["dias"]:
            rus.append(ru)
    return rus


def main():
    if len(sys.argv) > 1:
        html = open(sys.argv[1], encoding="utf-8").read()
        hoje = date.fromisoformat(sys.argv[2]) if len(sys.argv) > 2 else None
    else:
        html = baixar(URL)
        hoje = None
    rus = ler(html, hoje)
    if not rus:
        print("Nenhum cardápio encontrado; arquivo não alterado.", file=sys.stderr)
        sys.exit(1)
    saida = {
        "atualizado": datetime.now(timezone.utc).isoformat(timespec="minutes"),
        "fonte": URL,
        "rus": rus,
    }
    with open("cardapio.json", "w", encoding="utf-8") as f:
        json.dump(saida, f, ensure_ascii=False, indent=1)
    print(f"{len(rus)} RUs salvos.")


if __name__ == "__main__":
    main()
