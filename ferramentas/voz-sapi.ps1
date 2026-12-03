# Processo de voz do Windows (SAPI 5): fica aberto e atende por linha (JSON).
# Pedidos: {"id":1,"cmd":"vozes"} e {"id":2,"cmd":"falar","voz":"<descricao>","texto":"...","arquivo":"C:/.../x.wav"}
# Resposta: uma linha JSON por pedido, com o mesmo id.
# Arquivo so com ASCII: o PowerShell 5.1 le script sem BOM na pagina antiga.

$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

$voz = New-Object -ComObject SAPI.SpVoice

function Responder($dados) {
  [Console]::Out.WriteLine(($dados | ConvertTo-Json -Compress -Depth 4))
  [Console]::Out.Flush()
}

function Listar-Vozes {
  $lista = @()
  foreach ($t in $voz.GetVoices()) {
    $desc = $t.GetDescription()
    # As vozes "Online" do adaptador NaturalVoiceSAPIAdapter dependem do servico
    # do Edge por dentro dele; o leitor fala com o Edge direto, sem o adaptador.
    if ($desc -match 'Online') { continue }
    $lcid = 0
    try { $lcid = [Convert]::ToInt32(($t.GetAttribute('Language') -split ';')[0], 16) } catch {}
    $idioma = ''
    try { $idioma = [Globalization.CultureInfo]::GetCultureInfo($lcid).Name } catch {}
    $genero = ''
    try { $genero = $t.GetAttribute('Gender') } catch {}
    $lista += @{ nome = $desc; idioma = $idioma; genero = $genero; rotulo = $desc }
  }
  return $lista
}

function Falar($pedido) {
  $alvo = $null
  foreach ($t in $voz.GetVoices()) { if ($t.GetDescription() -eq $pedido.voz) { $alvo = $t; break } }
  if (-not $alvo) { throw "voz nao encontrada: $($pedido.voz)" }
  $voz.Voice = $alvo
  $temp = $pedido.arquivo + '.parcial'
  $fluxo = New-Object -ComObject SAPI.SpFileStream
  $formato = New-Object -ComObject SAPI.SpAudioFormat
  $formato.Type = 34 # 24 kHz, 16 bits, mono
  $fluxo.Format = $formato
  $fluxo.Open($temp, 3, $false)
  try {
    $voz.AudioOutputStream = $fluxo
    [void]$voz.Speak($pedido.texto, 0)
  } finally {
    $fluxo.Close()
    $voz.AudioOutputStream = $null
  }
  Move-Item -LiteralPath $temp -Destination $pedido.arquivo -Force
}

Responder @{ id = 0; ok = $true; pronto = $true }
while ($true) {
  $linha = [Console]::In.ReadLine()
  if ($null -eq $linha) { break }
  if (-not $linha.Trim()) { continue }
  $pedido = $null
  try {
    $pedido = $linha | ConvertFrom-Json
    if ($pedido.cmd -eq 'vozes') {
      Responder @{ id = $pedido.id; ok = $true; vozes = @(Listar-Vozes) }
    } elseif ($pedido.cmd -eq 'falar') {
      Falar $pedido
      Responder @{ id = $pedido.id; ok = $true }
    } else {
      Responder @{ id = $pedido.id; ok = $false; erro = 'comando desconhecido' }
    }
  } catch {
    $id = $null; if ($pedido) { $id = $pedido.id }
    Responder @{ id = $id; ok = $false; erro = $_.Exception.Message }
  }
}
