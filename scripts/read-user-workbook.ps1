param([Parameter(Mandatory=$true)][string]$Path)

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($Path)
try {
  function Read-XmlEntry([string]$name) {
    $entry = $zip.GetEntry($name)
    $reader = New-Object IO.StreamReader($entry.Open())
    try { return [xml]$reader.ReadToEnd() } finally { $reader.Dispose() }
  }
  $sharedXml = Read-XmlEntry 'xl/sharedStrings.xml'
  $shared = @()
  foreach ($item in $sharedXml.sst.si) {
    if ($item.t) { $shared += [string]$item.t }
    else { $shared += (($item.r | ForEach-Object { [string]$_.t }) -join '') }
  }
  function Cell-Value($cell) {
    $value = [string]$cell.v
    if ($cell.t -eq 's') { return $shared[[int]$value] }
    if ($cell.t -eq 'inlineStr') { return [string]$cell.is.t }
    return $value
  }
  function Row-Map($row) {
    $map = @{}
    foreach ($cell in $row.c) {
      $column = ([string]$cell.r) -replace '\d', ''
      $map[$column] = Cell-Value $cell
    }
    return $map
  }
  $employeeSheet = Read-XmlEntry 'xl/worksheets/sheet1.xml'
  $employees = @()
  foreach ($row in ($employeeSheet.worksheet.sheetData.row | Select-Object -Skip 1)) {
    $c = Row-Map $row
    if (-not $c['D']) { continue }
    $date = '1900-01-01'
    if ($c['J']) { $date = ([datetime]'1899-12-30').AddDays([double]$c['J']).ToString('yyyy-MM-dd') }
    $employees += [ordered]@{
      UserName=$c['B']; DepartmentName=$c['C']; UserNO=$c['D']; Sex=$c['E'];
      ProfessionalTitle=$c['F']; Position=$c['G']; WageGrade=$c['H'];
      Status=1; HireDate=$date; HrNumber=$c['K']
    }
  }
  $departmentSheet = Read-XmlEntry 'xl/worksheets/sheet2.xml'
  $departments = @()
  foreach ($row in $departmentSheet.worksheet.sheetData.row) {
    $c = Row-Map $row
    if ($c['A']) { $departments += $c['A'] }
  }
  [ordered]@{departments=$departments; users=$employees} | ConvertTo-Json -Depth 4 -Compress
} finally { $zip.Dispose() }
