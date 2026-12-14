# Laver testfilerne i denne mappe. Kun opdigtede initialer, fag og indhold – ingen elevdata.
import openpyxl, docx, os
HER = os.path.dirname(os.path.abspath(__file__))
# Blokkalender: fanen "Blok" med uger og én række initialer + én række fag pr. klasse.
# 8 perioder, 4 med ABC (testlæreren).
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Info"; ws["A1"] = "Opdigtet blokkalender til test"
b = wb.create_sheet("Blok")
rows = [
  ["Ugenr.", "48-49", "50-51", "1-2", "3-4"],
  ["6. kl.", "ABC", "DEF", "ABC", "MNO"],
  ["", "TRI", "MAT", "KUL", "KRI"],
  ["7. kl.", "GHI", "ABC", "JKL", "ABC"],
  ["", "DAN", "ENG", "MAT", "ENG"],
]
for r in rows: b.append(r)
wb.save(os.path.join(HER, "blokkalender_demo.xlsx"))
# Forløbsplan som tabel i et andet format end skabelonen
d = docx.Document()
d.add_heading("Vikinger", 1)
d.add_paragraph("Fag: Historie")
d.add_paragraph("Klasse: 6. kl.")
t = d.add_table(rows=1, cols=5)
for i, h in enumerate(["Uge", "Tema", "Tirsdag", "Lektier", "Materialer"]): t.rows[0].cells[i].text = h
data = [
  ["2", "Hvem var vikingerne?", "1. Opstart (5 min): hvad ved vi?\n2. Læs side 4-7\n3. Tankekort i grupper", "Læs side 8", "Grundbog s. 4-8"],
  ["3", "Rejser og handel", "1. Kort over rejserne\n2. Makkerarbejde: handelsvarer", "Find et billede af et vikingeskib", "Atlas"],
  ["4", "Runer", "1. Skriv dit navn med runer\n2. Fremlæggelse", "", "Runealfabet (ark)"],
]
for row in data:
  cells = t.add_row().cells
  for i, v in enumerate(row): cells[i].text = v
d.save(os.path.join(HER, "forloeb_tabel.docx"))
print("fixtures lavet")
