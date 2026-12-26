# Verificador do totem: somente leitura. Nao mostra senhas nem o conteudo de arquivos.
$ErrorActionPreference = 'SilentlyContinue'
$saida = Join-Path $PSScriptRoot 'resultado-totem.txt'
$linhas = New-Object System.Collections.ArrayList
function Diz($t) { [void]$linhas.Add([string]$t); Write-Host $t }
function Lista($itens) { if ($itens) { foreach ($i in $itens) { Diz "  $i" } } else { Diz '  (nada encontrado)' } }

$padrao = 'autotef|tef|stone|pagar\.?me|sitef|paygo|pgweb|dpos|linx|pshub|delphin|pinpad|ingenico'

Diz "VERIFICACAO DO TOTEM - $(Get-Date -Format 'dd/MM/yyyy HH:mm')"

Diz ''
Diz '1. AutoTEF respondendo em localhost:8000'
$http = 0
try {
  $pedido = [System.Net.WebRequest]::Create('http://localhost:8000/api/Healthcheck')
  $pedido.Timeout = 15000
  $resposta = $pedido.GetResponse()
  $http = [int]$resposta.StatusCode
  $resposta.Close()
} catch {
  $falha = $_.Exception
  while ($falha -and -not $falha.Response) { $falha = $falha.InnerException }
  if ($falha) { $http = [int]$falha.Response.StatusCode }
}
if ($http -eq 200) { Diz '  SIM, e o pinpad esta conectado' }
elseif ($http -eq 400) { Diz '  SIM, mas falta ativar ou o pinpad nao foi encontrado (400)' }
elseif ($http -gt 0) { Diz "  Algo respondeu com codigo $http; pode nao ser o AutoTEF" }
else { Diz '  NAO respondeu' }

Diz ''
Diz '2. Servicos do Windows ligados a TEF ou ao sistema antigo'
Lista (Get-WmiObject Win32_Service | Where-Object { "$($_.Name) $($_.DisplayName) $($_.PathName)" -match $padrao } |
  ForEach-Object { "$($_.Name) | $($_.State) | inicio: $($_.StartMode) | $($_.PathName)" })

Diz ''
Diz '3. Programas abertos agora'
Lista (Get-Process | Where-Object { "$($_.Name) $($_.Path)" -match $padrao } | ForEach-Object { "$($_.Name) | $($_.Path)" } | Sort-Object -Unique)

Diz ''
Diz '4. Pastas em C:\ e Arquivos de Programas'
$raizes = @('C:\', $env:ProgramFiles, ${env:ProgramFiles(x86)}) | Where-Object { $_ -and (Test-Path $_) }
$pastas = @()
foreach ($raiz in $raizes) { $pastas += Get-ChildItem $raiz -Directory | Where-Object { $_.Name -match ($padrao + '|^client$') } | ForEach-Object { $_.FullName } }
Lista $pastas

Diz ''
Diz '5. Arquivos de TEF dentro de C:\Delphin (so os nomes)'
$arquivos = @()
if (Test-Path 'C:\Delphin') {
  $arquivos = Get-ChildItem 'C:\Delphin' -Recurse | Where-Object { -not $_.PSIsContainer -and $_.Name -match 'tef|stone|pagarme|pinpad|pshub|dpos|clisitef|pgweb' } |
    Select-Object -First 40 | ForEach-Object { $_.FullName }
}
Lista $arquivos

Diz ''
Diz '6. Portas locais abertas e o programa de cada uma'
Lista (Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in 7777, 8000, 8891, 4096, 60906 } |
  ForEach-Object { "$($_.LocalPort) | $((Get-Process -Id $_.OwningProcess).Name)" } | Sort-Object -Unique)

Diz ''
Diz '7. Pinpad (portas COM e USB)'
Lista (Get-WmiObject Win32_PnPEntity | Where-Object { $_.Name -match 'COM\d+|ingenico|lane' } | ForEach-Object { "$($_.Name) | $($_.Status)" })

Diz ''
Diz '8. Impressoras'
Lista (Get-WmiObject Win32_Printer | ForEach-Object { "$($_.Name)$(if ($_.Default) { ' | PADRAO' })" })

Diz ''
Diz '9. Node.js e Chrome'
$node = Get-Command node
Diz "  Node: $(if ($node) { & node --version } else { 'NAO instalado' })"
$chrome = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe" | Where-Object { Test-Path $_ }
Diz "  Chrome: $(if ($chrome) { 'instalado' } else { 'NAO encontrado' })"
Diz "  Windows: $((Get-WmiObject Win32_OperatingSystem).Caption)"

$linhas | Out-File $saida -Encoding utf8
Write-Host ''
Write-Host "Pronto. Resultado salvo em: $saida"
