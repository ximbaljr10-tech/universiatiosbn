


import fs from 'fs'
import moment from 'moment-timezone'
import express from 'express'
import makeWASocket, {
    DisconnectReason, getContentType, sha256, decryptPollVote,
    WA_DEFAULT_EPHEMERAL, makeCacheableSignalKeyStore, isJidBroadcast,
    fetchLatestBaileysVersion, generateForwardMessageContent, prepareWAMessageMedia,
    generateWAMessageFromContent, generateMessageID, downloadContentFromMessage, BufferJSON
} from '@whiskeysockets/baileys'
import chalk from 'chalk'
import util from 'util'
import path from 'path'
import { fileURLToPath } from 'url'
import { exec, spawn, execSync } from 'child_process'
import NodeCache from 'node-cache'
import { Boom } from '@hapi/boom'
import session from 'express-session'
import QRCode from 'qrcode'


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

moment.tz.setDefault('America/Fortaleza');
moment.locale('pt-br');

const app = express();

const baileysCache = new NodeCache({ stdTTL: 0, useClones: false });


const dono = "558491661252@s.whatsapp.net"

const config = JSON.parse(fs.readFileSync('./config/config.json'))
const prefixo = config.prefixo;


app.use(session({
    secret: '#Ko0ek|mo)W(MD)PSOMDMAP30q@@#!)#(ksm',
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false } // true se for HTTPS
}));


function proteger(req, res, next) {
    if (req.session && req.session.authenticated) {
        return next();
    }
    res.redirect('/login');
}



const frasesAtivo = [
    "estou ativo",
    "aqui estou!",
    "pronto e funcionando",
    "estou online",
    "ativo no sistema"
];

// Frases possíveis que o bot responde quando recebe a mensagem de atividade
const respostasAtivo = [
    "confirmado!",
    "tô na escuta!",
    "ok, ativo aqui!",
    "sim, estou funcionando!",
    "estou online!"
];



const modernHtml = (titulo, subtitulo = '') => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${titulo}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap" rel="stylesheet">
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: 'Inter', sans-serif;
    }
    body {
        margin: 0;
        height: 100vh;
        background: url('/logo.png') no-repeat center center fixed;
        background-size: cover;
        display: flex;
        justify-content: center;
        align-items: center;
        font-family: 'Inter', sans-serif;
        background-color: #f0f2f5;
      }
    .container {
      background: white;
      padding: 2rem 3rem;
      border-radius: 12px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.1);
      text-align: center;
      max-width: 90%;
      width: 400px;
    }
    h1 {
      font-size: 1.8rem;
      margin-bottom: 0.5rem;
    }
    p {
      color: #555;
      margin-top: 0.5rem;
      font-size: 1rem;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>${titulo}</h1>
    ${subtitulo ? `<p>${subtitulo}</p>` : ''}
  </div>
</body>
</html>`;



const modernHtmlredirect = (titulo, subtitulo = '') => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${titulo}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap" rel="stylesheet">
  <style>

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: 'Inter', sans-serif;
    }
    body {
        margin: 0;
        height: 100vh;
        background: url('/logo.png') no-repeat center center fixed;
        background-size: cover;
        display: flex;
        justify-content: center;
        align-items: center;
        font-family: 'Inter', sans-serif;
        background-color: #f0f2f5;
      }
    .container {
      background: white;
      padding: 2rem 3rem;
      border-radius: 12px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.1);
      text-align: center;
      max-width: 90%;
      width: 400px;
    }
    h1 {
      font-size: 1.8rem;
      margin-bottom: 0.5rem;
    }
    p {
      color: #555;
      margin-top: 0.5rem;
      font-size: 1rem;
    }
  </style>

   <script>
            setTimeout(() => {
              window.location.href = '/painel';
            }, 2000);
          </script>
</head>
<body>
  <div class="container">
    <h1>${titulo}</h1>
    ${subtitulo ? `<p>${subtitulo}</p>` : ''}
  </div>
</body>
</html>`;





function sleep(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}

app.set('trust proxy', 1);
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.set('json spaces', 4);

app.get('/painel', proteger, (req, res) => {
    res.sendFile(path.join(__dirname, 'private', 'painel.html'));
});

app.get('/', proteger, (req, res) => {
    res.sendFile(path.join(__dirname, 'private', 'painel.html'));
});


app.get('/logout', proteger, (req, res) => {
    req.session.destroy(() => {
        res.send(modernHtmlredirect('Sessão encerrada', 'Você saiu do sistema.'));
    });
});

app.get('/reiniciar', proteger, async (req, res) => {
    const session = baileysCache.get('1');
    if (!session) {
        return res.send(modernHtmlredirect('Erro ao Reiniciar', 'Sessão não encontrada.'));
    }

    session.end();
    return res.send(modernHtmlredirect('Reiniciando...', 'Aguarde alguns instantes.'));
});

app.get('/apagarqr', proteger, async (req, res) => {
    let qrcodedet = JSON.parse(fs.readFileSync('./config/config.json', 'utf-8'));
    const session = baileysCache.get('1');

    if (!session) {
        return res.send(modernHtmlredirect('Erro ao apagar QRCode', 'Sessão não encontrada.'));
    }

    session.killSession();
    qrcodedet.status = 'offline';
    fs.writeFileSync('./config/config.json', JSON.stringify(qrcodedet, null, 2) + '\n');
    return res.send(modernHtmlredirect('QR Code apagado com sucesso', 'Aguarde a geração de um novo.'));
});

app.get('/gerarqr', proteger, async (req, res) => {
    const qrcodedet = JSON.parse(fs.readFileSync('./config/config.json', 'utf-8'));

    if (qrcodedet.status === 'online') {
        return res.send(modernHtmlredirect('Bot Online', 'Não é necessário exibir o QR Code.'));
    }

    const qrcodiii = await QRCode.toDataURL(qrcodedet.code);

    const html = `
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>

        body {
        margin: 0;
        height: 100vh;
        background: url('/logo.png') no-repeat center center fixed;
        background-size: cover;
        display: flex;
        justify-content: center;
        align-items: center;
        font-family: 'Inter', sans-serif;
        background-color: #f0f2f5;
      }

          .center {
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100vh;
          }
          img {
            max-width: 100%;
            height: auto;
          }
        </style>

        <script>
  setTimeout(() => {
    location.reload();
  }, 5000);
</script>

      </head>
      <body>
        <div class="center">
          <img src="${qrcodiii}" alt="QR Code">
        </div>
      </body>
    </html>`;

    return res.send(html);
});


app.get('/login', (req, res) => {
    const html = `
    <style>
      form {
        background: rgba(255, 255, 255, 0.9);
        padding: 2rem 2.5rem;
        border-radius: 12px;
        box-shadow: 0 4px 20px rgba(0,0,0,0.1);
        display: flex;
        flex-direction: column;
        gap: 1.2rem;
        width: 320px;
      }
      input {
        padding: 0.8rem 1rem;
        border-radius: 10px;
        border: 1px solid #ccc;
        font-size: 1rem;
        outline: none;
        transition: border 0.3s, box-shadow 0.3s;
      }
      input:focus {
        border-color: #6366f1;
        box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.2);
      }
      button {
        background: linear-gradient(to right, #6366f1, #4f46e5);
        color: white;
        padding: 0.8rem 1rem;
        border: none;
        border-radius: 10px;
        font-size: 1rem;
        cursor: pointer;
        transition: background 0.3s ease;
      }
      button:hover {
        background: linear-gradient(to right, #4f46e5, #3730a3);
      }
    </style>
    <form method="POST" action="/login">
      <input type="text" name="username" placeholder="👤 Usuário" required>
      <input type="password" name="password" placeholder="🔒 Senha" required>
      <button type="submit">Entrar</button>
    </form>
  `;
    res.send(modernHtml('Login', html));
});



app.post('/login', (req, res) => {
    const { username, password } = req.body;
    if (username === config.user && password === config.pass) {
        req.session.authenticated = true;
        req.session.username = username;
        res.redirect('/painel');
    } else {
        res.send(modernHtmlredirect('Credenciais inválidas', 'Usuário ou senha incorretos.'));
    }
});


app.get('/authuser', (req, res) => {
    if (req.session && req.session.authenticated) {
        res.json({
            autenticado: true,
            usuario: req.session.username
        });
    } else {
        res.status(401).json({
            autenticado: false,
            mensagem: 'Usuário não autenticado'
        });
    }
});

app.use(express.static(path.join(__dirname, 'arquivos')));



import { useMySQLAuthState } from 'mysql-baileys'

import pino from 'pino'
import pinoPretty from 'pino-pretty'

const prettyStream = pinoPretty({ colorize: true })

const logger = pino(
    {
        level: 'silent'
    },
    prettyStream
)

logger.level = 'silent'

const msgRetryCounterCache = new NodeCache();
const groupCache = new NodeCache({ stdTTL: 0, useClones: false });


async function startA() {



    const version = [2, 3000, 1027470119];
    //const { isLatest } = await fetchLatestBaileysVersion()

    const { state, saveCreds, removeCreds } = await useMySQLAuthState({
        host: 'localhost',
        port: 3306,
        user: 'conecta',
        password: '#p7kldomin468a@',
        database: 'sbn',
        tableName: 'sbn',
        session: "universitario",
    })

    const configgp = JSON.parse(fs.readFileSync('./config/config.json'))


    console.log(chalk.keyword("green")("Iniciando o BOT..."))
    const conn = makeWASocket({
        version,
        logger,
        printQRInTerminal: false,
        defaultQueryTimeoutMs: 60_000,
        connectTimeoutMs: 25_000,
        keepAliveIntervalMs: 30_000,
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, logger),
        },
        msgRetryCounterCache,
        ...(config.sogrupo === 'sim' ? { shouldIgnoreJid: jid => jid !== configgp.idgrupo } : {}),
        generateHighQualityLinkPreview: false,
        cachedGroupMetadata: async (jid) => groupCache.get(jid),
        customUploadHosts: [
            { hostname: 'media.fcgh28-1.fna.whatsapp.net', maxContentLengthBytes: NaN },
            { hostname: 'media.fgru11-1.fna.whatsapp.net', maxContentLengthBytes: NaN },
            { hostname: 'media.fsdu2-1.fna.whatsapp.net', maxContentLengthBytes: NaN },
            { hostname: 'media.frao1-1.fna.whatsapp.net', maxContentLengthBytes: NaN },
            { hostname: 'media.fcgh20-1.fna.whatsapp.net', maxContentLengthBytes: NaN },
            { hostname: 'media.fpoa33-1.fna.whatsapp.net', maxContentLengthBytes: NaN },
            { hostname: 'media.fbel2-1.fna.whatsapp.net', maxContentLengthBytes: NaN },
            { hostname: 'mmg.whatsapp.net', maxContentLengthBytes: NaN }
        ],

    })

    baileysCache.set('1', conn);

    conn.ev.on('group-participants.update', async (event) => {
        const { id, action, participants, author } = event;
        const anu = event;

       
            let groupData = await conn.groupMetadata(id)
        

            groupCache.set(id, groupData)
        


        if (id === configgp.idgrupo) {
            if (action === 'remove') {
                let usuariosRemovidos = [];

                const listacad = JSON.parse(fs.readFileSync('./Dados/lista.json'));

                for (let participant of participants) {

                    const usuarioregistradocad = listacad.usuarios.find(user => user.id === participant || user.lid === participant);

                    if (usuarioregistradocad) {
                        listacad.usuarios = listacad.usuarios.filter(user => user.id !== participant || user.lid === participant);
                        let idAluno = usuarioregistradocad.id || 'Desconhecido';
                        usuariosRemovidos.push(idAluno);
                    }
                }

                if (usuariosRemovidos.length > 0) {
                    conn.sendMessage(id, {
                        text: `📢 *Aluno(s) Removidos*\n\n` +
                            `@${usuariosRemovidos.map(cadastross => cadastross?.split('@')[0]).join('\n@')}\n\n` +
                            `Foram removidos automaticamente da lista de cadastro por sair do grupo.`,
                        mentions: usuariosRemovidos
                    });
                    await fs.writeFileSync('./Dados/lista.json', JSON.stringify(listacad, null, 2) + '\n');
                }
            } else if (action === 'add') {

                const sett = JSON.parse(fs.readFileSync('./config/config.json'))

                let ppUrl;
                try {
                    ppUrl = await conn.profilePictureUrl(from, 'image')
                } catch {
                    ppUrl = 'https://www.pirangi.sp.gov.br/uploads/images/dadbe2ab86cc53f07c8309b0b96a4c56.jpg';
                }
                let boasVindas = `@${participants.map(p => p.split('@')[0]).join(', @')} Aqui você vai encontrar todas as informações sobre o transporte universitario e participar das votações para definir o trajeto.

        🚍 *Como funciona a lista de transporte?*
        
        1️⃣ Você precisa se cadastrar para poder votar na enquete, que abre todos os dias úteis às 19:00 do dia anterior à viagem e se encerra às 10:00 do dia da viagem.
        
        2️⃣ Para se cadastrar, basta digitar *cadastrar*.
        
        3️⃣Após o cadastro, você poderá participar das listas diárias por meio das enquetes, ajudando a definir os destinos do transporte.
        
        ⚠️ Lembre-se: o cadastro é necessário para poder votar na enquete!
        
        Qualquer dúvida, estamos à disposição! 🙌
        `;

                if (sett.botao === 'sim') {



                    let messagea = await prepareWAMessageMedia({ image: { url: ppUrl } }, { upload: conn.waUploadToServer });

                    const interactiveMessage = {
                        interactiveMessage: {
                            header: {
                                title: '🎉 *Bem-vindo(a) ao grupo de Transporte Universitário!* 🎉',
                                subtitle: ' ',
                                imageMessage: messagea.imageMessage,
                                hasMediaAttachment: true
                            },
                            body: { text: boasVindas },
                            contextInfo: {
                                mentionedJid: participants,
                            },
                            footer: { text: 'Desenvolvido Por Gsdev 84991661252' },
                            nativeFlowMessage: {
                                buttons: [{
                                    name: "quick_reply",
                                    buttonParamsJson: JSON.stringify({
                                        "display_text": 'Se Cadastrar',
                                        "id": 'cadastrar',
                                        "disabled": false
                                    })
                                }],
                                messageParamsJson: ''
                            }
                        }
                    }


                    await conn.relayMessage(id, interactiveMessage, {})

                } else {

                    await conn.sendMessage(id, { image: { url: ppUrl }, caption: '🎉 *Bem-vindo(a) ao grupo de Transporte Universitário!* 🎉\n\n' + boasVindas })

                }
            }
        }


    })

    conn.ev.on('messages.upsert', async ({ messages }) => {
        try {

            for (const message of messages) {
                const mek = message
                if (!mek.message) continue;
                if (mek.message.protocolMessage) continue;
                if (mek.key && mek.key.remoteJid == 'status@broadcast') continue;
                const m = mek
                console.log(m)
                if (!m.message) continue;
                var type = getContentType(m.message)
                var body = (type === 'conversation') ? m.message.conversation : (type === 'extendedTextMessage') ? m.message.extendedTextMessage.text : (type == 'templateButtonReplyMessage') ? m.message.templateButtonReplyMessage.selectedId : (type == "buttonsResponseMessage") ? m.message.buttonsResponseMessage.selectedButtonId : ''
                const button = (type == 'templateButtonReplyMessage') ? m.message.templateButtonReplyMessage.selectedId : (type == "buttonsResponseMessage") ? m.message.buttonsResponseMessage.selectedButtonId : ''
                const isCmd = body.startsWith(prefixo)
                const isBot = m.key.fromMe ? true : false
                const sender = m.key.fromMe ? conn.user.id : m.key.remoteJid.endsWith('@g.us') ? m.key.participant : m.key.remoteJid
                const Isbloq = m.key?.fromMe && (mek.status === 1);
                const from = m.key.remoteJid
                const botNumber = conn.user.id.split(':')[0] + '@s.whatsapp.net'

                const txtminuscullo = body.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, "").trim()
                const args = body.trim().split(/ +/).slice(1)
                const txtcm = args.join(' ')
                const txtcmd = txtcm.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, "").trim()
                const reply = async (texto, mention) => { await conn.sendMessage(from, { text: texto, mentions: mention ? mention : [] }, { quoted: m }) };

                const command = isCmd ? body.slice(1).trim().split(/ +/).shift().toLocaleLowerCase().normalize('NFD').replace(/\p{Mn}/gu, "") : null
                const listaca = JSON.parse(fs.readFileSync('./Dados/lista.json'));
                const automacdb = JSON.parse(fs.readFileSync('./Dados/pendente.json'));
                const automacdb2 = JSON.parse(fs.readFileSync('./Dados/pendente2.json'));
                const automacdb3 = JSON.parse(fs.readFileSync('./Dados/pendente3.json'));

                const setts = JSON.parse(fs.readFileSync('./config/config.json'))


                const isGroup = from.endsWith('@g.us');
                const groupMetadata = isGroup ? await conn.getGroupMetadataV2(from, []) : {};
                const groupMembers = isGroup ? groupMetadata.participants : [];
                const groupAdmins = isGroup ? groupMembers.filter(i => i.admin === "admin" || i.admin === "superadmin").map(i => [i.id, i.phoneNumber ? `${i.phoneNumber}` : null].filter(Boolean)).flat() : '';
                const isGroupAdmins = groupAdmins.includes(sender) || false;
                const usuarioregistrado = listaca.usuarios.some(user => user.id === sender || user.lid === sender);

                const isCreator = sender === dono || isBot

                const horaAtual = moment().format('HH:mm:ss');

                const pushName = m.pushName || ''
                const msgRecebida = body.trim().toLowerCase();

                if (isBot && frasesAtivo.some(frase => frase.toLowerCase() === msgRecebida)) {
                    await sleep(1000);
                    const respostaAleatoria = respostasAtivo[Math.floor(Math.random() * respostasAtivo.length)];

                    await conn.sendMessage(conn.user.id.split(':')[0] + "@s.whatsapp.net", {
                        text: respostaAleatoria
                    }, { quoted: m });
                }
                if (!isGroup) {
                    console.log(chalk.green.bold(`[MENSAGEM]`), chalk.yellow('[PRIVADO] Usuário:'), chalk.magenta.bold(pushName));
                } else {
                    console.log(chalk.green.bold(`[MENSAGEM]`), chalk.yellow('[GRUPO] Participante:'), chalk.magenta.bold(pushName));
                }

                if (body.startsWith('=>')) {
                    if (!isCreator) return
                    function Return(sul) {
                        sat = JSON.stringify(sul, null, 2)
                        bang = util.format(sat)
                        if (sat == undefined) {
                            bang = util.format(sul)
                        }
                        return reply(bang)
                    }
                    try {
                        reply(util.format(eval(`(async () => { return ${body.slice(3)} })()`)))
                        return console.log(chalk.black(chalk.red('[ EVAL ]')), chalk.green("de " + m.sender.replace("@s.whatsapp.net", "")))
                    } catch (e) {
                        reply(String(e))
                    }
                }

                if (body.startsWith('>>')) {
                    if (!isCreator) return
                    try {
                        return reply(JSON.stringify(eval(`async function asdf(){ ${body.slice(3)}} asdf()`), null, '\t'))
                    } catch (e) {
                        reply(`${e}`)
                    }
                }

                if (body.startsWith('>')) {
                    if (!isCreator) return
                    try {
                        return reply(JSON.stringify(eval(body.slice(2)), null, '\t'))
                    } catch (e) {
                        reply(`${e}`)
                    }
                }

                if (body.startsWith('$')) {
                    if (!isCreator) return
                    exec(body.slice(2), (err, stdout) => {
                        if (err) return reply(err)
                        if (stdout) return reply(stdout)
                    })
                    return console.log(chalk.black(chalk.red('[ EVAL ]')), chalk.green("de " + m.sender.replace("@s.whatsapp.net", "")))
                }

                if (!isGroup && config.sogrupo === 'sim' && m.key.remoteJid != configgp.idgrupo) return

                const pollMessages = JSON.parse(fs.readFileSync('./Dados/enquetes.json'))

                if (isBot && (type == 'pollCreationMessage' || type == 'pollCreationMessageV3')) {


                    var expressaoRegular = /(\b\d{1,2}\/\d{1,2}\b)/;

                    const messagepoll = (m.message?.pollCreationMessage) ? m.message?.pollCreationMessage?.name : m.message?.pollCreationMessageV3?.name

                    var resultadodia = messagepoll.match(expressaoRegular);

                    pollMessages[m.key.id] = {
                        data: Array.from(m.message.messageContextInfo.messageSecret),
                        dia: resultadodia[0],
                        ...m.message
                    };

                    await fs.writeFileSync('./Dados/enquetes.json', JSON.stringify(pollMessages))
                }

                let targetResult

                const getVoteFromPollMessage = poll => {
                    const pollMsgId = poll.pollCreationMessageKey.id
                    if (!pollMessages[pollMsgId]) return ''

                    const pollCreationMsg = pollMessages[pollMsgId]
                    const pollCreatorJid = conn.user.lid.split(':')[0] + '@lid'

                    const voterJid = sender

                    // Ajuste para decodificar corretamente base64 para Uint8Array
                    const base64Key = pollMessages[pollMsgId].data
                    const binaryKey = Buffer.from(base64Key, 'base64')
                    const pollEncKey = new Uint8Array(binaryKey)

                    const voteMsg = decryptPollVote(poll.vote, {
                        pollCreatorJid,
                        pollMsgId,
                        pollEncKey,
                        voterJid
                    })

                    const votes = voteMsg.selectedOptions.map(option => option.toString())
                    const optionSelected = []

                    for (const { optionName } of pollCreationMsg.pollCreationMessage?.options || pollCreationMsg.pollCreationMessageV3?.options) {
                        if (votes.indexOf(sha256(Buffer.from(optionName)).toString()) > -1) optionSelected.push(optionName)
                    }

                    return {
                        dia: pollMessages[pollMsgId].dia,
                        user: voterJid,
                        votes: optionSelected
                    }
                }


                var enquet = (type == "pollUpdateMessage") ? getVoteFromPollMessage(m.message.pollUpdateMessage) : ''

                if (type == "pollUpdateMessage") {
                    if (!usuarioregistrado) return reply(`@${sender.split('@')[0]}` + ' Opss.. você ainda não se cadastrou para realizar esta ação escreva: cadastrar', [sender])


                    const datanew2 = moment();
                    const horakk = datanew2.hours();

                    const viagem = JSON.parse(fs.readFileSync('./Dados/viagem.json'))

                    if (!viagem.dia[enquet.dia]) {
                        viagem.dia[enquet.dia] = [];
                    }

                    const existevoto = viagem.dia[enquet.dia].findIndex(item => item.id === sender || item.lid === sender);

                    if (existevoto >= 0) {
                        if (!enquet.votes || !Array.isArray(enquet.votes) || enquet.votes.length === 0) {
                            if (!(horakk >= 19 || horakk < 10)) return reply(`@${sender.split('@')[0]}` + ' Opss.. você não pode apagar o nome na lista após o horário limite!\n\nFaça sua justificativa de não poder ir.', [sender])

                            viagem.dia[enquet.dia].splice(existevoto, 1);

                        } else {
                            if (!(horakk >= 19 || horakk < 10)) return reply(`@${sender.split('@')[0]}` + ' Opss.. você não pode modificar o voto na lista após o horário limite!', [sender])

                            viagem.dia[enquet.dia][existevoto].enquet = enquet.votes[0];

                        }


                    } else {
                        if (!(horakk >= 19 || horakk < 10)) return reply(`@${sender.split('@')[0]}` + ' Opss.. você não pode colocar o nome na lista após o horário limite!', [sender])

                        viagem.dia[enquet.dia].push({ id: sender, enquet: enquet.votes[0] })

                    }

                    await fs.writeFileSync('./Dados/viagem.json', JSON.stringify(viagem))



                }
                if (!Isbloq && !usuarioregistrado && (button === 'cadastrar' || txtminuscullo === 'registro' || txtminuscullo === 'registrar' || txtminuscullo === 'registra' || txtminuscullo === 'cadastro' || txtminuscullo === 'cadastrar')) {
                    automacdb.push({ id: sender, status: 1, fim: 0, nome: '', univ: '' })
                    await fs.writeFileSync('./Dados/pendente.json', JSON.stringify(automacdb, null, 2) + '\n');
                    reply(`Qual o seu nome e sobrenome?`)
                    return

                }
                /*if (usuarioregistrado && (txtminuscullo === 'lembrete' || txtminuscullo === 'lembrar' || txtminuscullo === 'ser lembrado' || txtminuscullo === 'lembra' || txtminuscullo === 'ser notificado' ||  txtminuscullo === 'quero ser notificado')) {
                  automacdb2.push({ id: sender, status: 1, fim: 0 })
                  await fs.writeFileSync('./Dados/pendente2.json', JSON.stringify(automacdb2, null, 2) + '\n');
                  reply(`Qual tipo?\nOPÇÕES\n1: TODOS OS DIAS\n2: DIAS SEGUIDOS\n3: DIAS SEPARADOS`)
                  return
          
                }*/





                if (!Isbloq && (isGroupAdmins || isCreator) && (txtminuscullo.startsWith('remover') || txtminuscullo.startsWith('remove'))) {

                    const txtSemCarona = txtminuscullo.replace(/remover|remove/g, "").replace(/[@\-\+\d]/g, '').trim();

                    if (txtSemCarona.length >= 1) {
                        const viagemmmm2 = JSON.parse(fs.readFileSync('./Dados/viagem2.json'));

                        const datanew3 = moment();

                        const dia3 = datanew3.format('DD');
                        const mes3 = datanew3.format('MM');

                        if (!viagemmmm2.dia[`${dia3 + '/' + mes3}`]) {
                            viagemmmm2.dia[`${dia3 + '/' + mes3}`] = [];
                        }


                        const existevoto = viagemmmm2.dia[`${dia3 + '/' + mes3}`].findIndex(item => item.nome.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, "").trim() === txtSemCarona);

                        if (existevoto < 0) return reply('Não encontrei pessoa com esse nome, parece que este número já foi excluido da lista');
                        viagemmmm2.dia[`${dia3 + '/' + mes3}`].splice(existevoto, 1);
                        await fs.writeFileSync('./Dados/viagem2.json', JSON.stringify(viagemmmm2));
                        reply('Removido com sucesso!!');

                        return;
                    } else {

                        const quotedd = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;
                        if (quotedd) {
                            quotedd.sender = m.message?.extendedTextMessage?.contextInfo?.participant.split(":")[0] || m.message?.extendedTextMessage?.contextInfo?.participant;
                        }
                        const mentioned = m.message?.extendedTextMessage?.contextInfo?.mentionedJid

                        let target = (mentioned && mentioned[0]) ? mentioned[0] : quotedd ? quotedd.sender : body.replace(/[^0-9]/g, '');
                        if (!target || target === '' || target === null) return reply('Marque alguém, Marque alguma mensagem ou retorne um número válido que esteja no WhatsApp')
                        if (!mentioned || !mentioned[0]) {
                            let [targetResult] = await conn.onWhatsApp(target);
                            if (!targetResult?.exists) return reply('Marque alguém, Marque alguma mensagem ou retorne um número válido que esteja no WhatsApp');
                        }
                        const viagemmmm = JSON.parse(fs.readFileSync('./Dados/viagem.json'));

                        const datanew3 = moment();

                        const dia3 = datanew3.format('DD');
                        const mes3 = datanew3.format('MM');

                        if (!viagemmmm.dia[`${dia3 + '/' + mes3}`]) {
                            viagemmmm.dia[`${dia3 + '/' + mes3}`] = [];
                        }

                        const existevoto = viagemmmm.dia[`${dia3 + '/' + mes3}`].findIndex(item => item.id === (targetResult ? targetResult.jid : `${target.replace(/[^0-9]/g, '')}@lid`));
                        if (existevoto < 0) return reply('Parece que este número já foi excluido da lista');
                        viagemmmm.dia[`${dia3 + '/' + mes3}`].splice(existevoto, 1);
                        await fs.writeFileSync('./Dados/viagem.json', JSON.stringify(viagemmmm));
                        reply('Removido com sucesso!!');

                    }
                    return

                }




                if (!Isbloq && (isGroupAdmins || isCreator) && (txtminuscullo === 'add' || txtminuscullo === 'adicionar' || txtminuscullo === 'adiciona' || txtminuscullo === 'adc' || txtminuscullo === 'incluir' || txtminuscullo === 'inclui' || txtminuscullo === 'inserir' || txtminuscullo === 'inseri')) {
                    automacdb3.push({ id: sender, status: 1, fim: 0, nome: '', univ: '', opc: "", dia: "", userlista: false, userdados: {} })
                    await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');
                    if (setts.botao === 'sim') {

                        const interactiveMessage = {
                            interactiveMessage: {
                                header: {
                                    title: 'Viagem',
                                    subtitle: ' ',
                                    hasMediaAttachment: false
                                },
                                body: { text: "Para qual dia?" },

                                footer: { text: 'Desenvolvido Por Gsdev 84991661252' },
                                nativeFlowMessage: {
                                    buttons: [{
                                        name: "quick_reply",
                                        buttonParamsJson: JSON.stringify({
                                            "display_text": 'Hoje',
                                            "id": 'hoje',
                                            "disabled": false
                                        })
                                    }, {
                                        name: "quick_reply",
                                        buttonParamsJson: JSON.stringify({
                                            "display_text": 'Amanhã',
                                            "id": 'amanha',
                                            "disabled": false
                                        })
                                    }],
                                    messageParamsJson: ''
                                }
                            }
                        }


                        const aa = await conn.relayMessage(from, interactiveMessage, {})

                    } else {

                        reply(`Para qual dia?\nHoje ou amanhã`)
                    }

                    return
                }

                if (!Isbloq && automacdb3.findIndex((element) => element?.id === sender) >= 0 && (type === 'conversation' || type === 'extendedTextMessage' || type == 'templateButtonReplyMessage' || type == 'buttonsResponseMessage')) {
                    let minusculouu = body.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, "")
                    const usuarioautomacdb3 = automacdb3.findIndex((element) => element?.id === sender);
                    let statusdb = automacdb3[usuarioautomacdb3].status

                    if (minusculouu === 'cancelar' ||
                        minusculouu === 'sair' ||
                        minusculouu === 'parar' ||
                        minusculouu === 'cancela' ||
                        minusculouu === 'para' ||
                        minusculouu === 'anular' ||
                        minusculouu === 'fechar' ||
                        minusculouu === 'finalizar' ||
                        minusculouu === 'finalize' ||
                        minusculouu === 'encerrar' ||
                        minusculouu === 'encerre' ||
                        minusculouu === 'fecha' ||
                        minusculouu === 'exit' ||
                        minusculouu === 'anula' ||
                        minusculouu === 'desistir' ||
                        minusculouu === 'desisto') {
                        automacdb3.splice(usuarioautomacdb3, 1);
                        await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');
                        return reply("Adicionar encerrado com sucesso.")
                    }


                    if (automacdb3[usuarioautomacdb3].fim === 1) {
                        if (minusculouu === 'sim' || minusculouu === 's' || minusculouu === 'ss' || minusculouu === 'ok' || minusculouu === 'simm' || minusculouu === 'simmm' || minusculouu === 'certo' || minusculouu === "correto" || minusculouu === "positivo") {


                            const viagem2 = JSON.parse(fs.readFileSync('./Dados/viagem2.json'))
                            const viagem2a = JSON.parse(fs.readFileSync('./Dados/viagem.json'))

                            const diaak = automacdb3[usuarioautomacdb3].dia

                            if (!viagem2.dia[diaak]) {
                                viagem2.dia[diaak] = [];
                            }

                            if (!viagem2a.dia[diaak]) {
                                viagem2a.dia[diaak] = [];
                            }

                            if (automacdb3[usuarioautomacdb3].userlista) {

                                viagem2a.dia[diaak].push({ id: automacdb3[usuarioautomacdb3].userdados.id, enquet: automacdb3[usuarioautomacdb3].opc })
                                await fs.writeFileSync('./Dados/viagem.json', JSON.stringify(viagem2a));

                            } else {

                                viagem2.dia[diaak].push({ nome: automacdb3[usuarioautomacdb3].nome, univ: automacdb3[usuarioautomacdb3].univ, enquet: automacdb3[usuarioautomacdb3].opc })
                                await fs.writeFileSync('./Dados/viagem2.json', JSON.stringify(viagem2, null, 2) + '\n');


                            }


                            automacdb3[usuarioautomacdb3] = { id: sender, status: 1, fim: 0, nome: '', univ: '', opc: "", dia: "", userlista: false, userdados: {} }

                            await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');



                            await reply(`Pessoa adicionada na lista com sucesso!!`);

                            await sleep(2000)

                            if (setts.botao === 'sim') {

                                const interactiveMessage = {
                                    interactiveMessage: {
                                        header: {
                                            title: 'Viagem',
                                            subtitle: ' ',
                                            hasMediaAttachment: false
                                        },
                                        body: { text: "Para qual dia?" },

                                        footer: { text: 'Desenvolvido Por Gsdev 84991661252' },
                                        nativeFlowMessage: {
                                            buttons: [{
                                                name: "quick_reply",
                                                buttonParamsJson: JSON.stringify({
                                                    "display_text": 'Hoje',
                                                    "id": 'hoje',
                                                    "disabled": false
                                                })
                                            }, {
                                                name: "quick_reply",
                                                buttonParamsJson: JSON.stringify({
                                                    "display_text": 'Amanhã',
                                                    "id": 'amanha',
                                                    "disabled": false
                                                })
                                            }],
                                            messageParamsJson: ''
                                        }
                                    }
                                }


                                await conn.relayMessage(from, interactiveMessage, {})

                            } else {
                                await conn.sendMessage(from, { text: 'Para qual dia?\nHoje ou amanhã' }, { quoted: m })
                            }
                        } else if (minusculouu === 'nao' || minusculouu === 'n' || minusculouu === 'nn') {
                            const viagem2 = JSON.parse(fs.readFileSync('./Dados/viagem2.json'))
                            const viagem2a = JSON.parse(fs.readFileSync('./Dados/viagem.json'))

                            const diaak = automacdb3[usuarioautomacdb3].dia


                            if (!viagem2.dia[diaak]) {
                                viagem2.dia[diaak] = [];
                            }

                            if (!viagem2a.dia[diaak]) {
                                viagem2a.dia[diaak] = [];
                            }


                            if (automacdb3[usuarioautomacdb3].userlista) {

                                viagem2a.dia[diaak].push({ id: automacdb3[usuarioautomacdb3].userdados.id, enquet: automacdb3[usuarioautomacdb3].opc })
                                await fs.writeFileSync('./Dados/viagem.json', JSON.stringify(viagem2a));

                            } else {

                                viagem2.dia[diaak].push({ nome: automacdb3[usuarioautomacdb3].nome, univ: automacdb3[usuarioautomacdb3].univ, enquet: automacdb3[usuarioautomacdb3].opc })
                                await fs.writeFileSync('./Dados/viagem2.json', JSON.stringify(viagem2, null, 2) + '\n');


                            }



                            automacdb3.splice(usuarioautomacdb3, 1);
                            await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');

                            await reply(`Pessoa adicionada na lista com sucesso!!`);

                            await sleep(2000)

                            const viagemm = JSON.parse(fs.readFileSync('./Dados/viagem.json'))
                            const viagemm2 = JSON.parse(fs.readFileSync('./Dados/viagem2.json'))

                            let dataq;


                            dataq = moment();


                            const dia = dataq.format('DD');
                            const mes = dataq.format('MM');
                            const diaDaSemana = dataq.format('dddd');

                            if (!viagemm.dia[`${dia + '/' + mes}`]) {
                                viagemm.dia[`${dia + '/' + mes}`] = [];
                                await fs.writeFileSync('./Dados/viagem.json', JSON.stringify(viagemm, null, 2) + '\n')

                                return reply('Ainda não possuo dados da viagem.')
                            }

                            if (!viagemm2.dia[`${dia + '/' + mes}`]) {
                                viagemm2.dia[`${dia + '/' + mes}`] = [];
                                await fs.writeFileSync('./Dados/viagem2.json', JSON.stringify(viagemm2, null, 2) + '\n')
                            }


                            const viagemmMembers = viagemm.dia[`${dia}/${mes}`].map((idd, index) => {
                                const usuario = listaca.usuarios.find(usuario => usuario.id === idd.id || usuario.lid === idd.id);
                                const nome = usuario ? usuario.nome : 'Usuário não encontrado';
                                const universidade = usuario ? usuario.univ : 'Universidade não encontrada';
                                return `${index + 1}. ${nome} (${universidade} ${idd.enquet})`;
                            }).join('\n');

                            const viagemm2Members = viagemm2.dia[`${dia}/${mes}`].map((item, index) => `${viagemm.dia[`${dia}/${mes}`].length + index + 1}. ${item.nome} (${item.univ} ${item.enquet})`).join('\n');
                            const idaCountTotal = viagemm.dia[`${dia}/${mes}`].filter(item => (item.enquet === 'IDA' || item.enquet === 'IDA E VOLTA')).length + viagemm2.dia[`${dia}/${mes}`].filter(item => (item.enquet === 'IDA' || item.enquet === 'IDA E VOLTA')).length;
                            const voltaCountTotal = viagemm.dia[`${dia}/${mes}`].filter(item => (item.enquet === 'VOLTA' || item.enquet === 'IDA E VOLTA')).length + viagemm2.dia[`${dia}/${mes}`].filter(item => (item.enquet === 'VOLTA' || item.enquet === 'IDA E VOLTA')).length;

                            const messgk = await conn.sendMessage(from, { text: `*${diaDaSemana.charAt(0).toUpperCase() + diaDaSemana.slice(1)} ${dia}/${mes}*\n\n${viagemmMembers}\n${viagemm2Members}\n\nIDA: ${idaCountTotal}\nVOLTA: ${voltaCountTotal}` }, { quoted: mek });



                            await conn.sendMessage(
                                from,
                                {
                                    pin: {
                                        type: 1, // 0 to remove
                                        time: 86400,
                                        key: messgk.key
                                    }
                                })


                        } else {
                            reply('Apenas sim ou não, caso queira desistir so escrever: sair.')

                        }

                    } else if (statusdb === 1) {
                        if (minusculouu != 'amanha' && minusculouu != 'hj' && minusculouu != 'hoje') return reply('Hoje ou amanhã?')

                        let dataatg;

                        if (minusculouu === 'amanha') {
                            dataatg = moment().add(1, 'day');
                        } else {
                            dataatg = moment();
                        }
                        const diai = dataatg.format('DD');
                        const mesi = dataatg.format('MM');

                        automacdb3[usuarioautomacdb3].dia = `${diai + "/" + mesi}`
                        automacdb3[usuarioautomacdb3].status = 2

                        await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');


                        if (setts.botao === 'sim') {

                            const interactiveMessage = {
                                interactiveMessage: {
                                    header: {
                                        title: 'Viagem',
                                        subtitle: ' ',
                                        hasMediaAttachment: false
                                    },
                                    body: { text: "Qual tipo de viagem?" },

                                    footer: { text: 'Desenvolvido Por Gsdev 84991661252' },
                                    nativeFlowMessage: {
                                        buttons: [{
                                            name: "quick_reply",
                                            buttonParamsJson: JSON.stringify({
                                                "display_text": 'IDA',
                                                "id": '1',
                                                "disabled": false
                                            })
                                        }, {
                                            name: "quick_reply",
                                            buttonParamsJson: JSON.stringify({
                                                "display_text": 'VOLTA',
                                                "id": '2',
                                                "disabled": false
                                            })
                                        }, {
                                            name: "quick_reply",
                                            buttonParamsJson: JSON.stringify({
                                                "display_text": 'IDA E VOLTA',
                                                "id": '3',
                                                "disabled": false
                                            })
                                        }],
                                        messageParamsJson: ''
                                    }
                                }
                            }


                            await conn.relayMessage(from, interactiveMessage, {})

                        } else {

                            await reply('Qual tipo de viagem?\nEscreva o número da opção abaixo\n\n1: IDA\n2: VOLTA\n3: IDA E VOLTA')

                        }
                    } else if (statusdb === 2) {
                        if (minusculouu === '' || minusculouu === undefined || minusculouu === null || minusculouu.length > 1) return reply('1, 2 ou 3');

                        let databsj;
                        if (minusculouu === "1") {
                            databsj = "IDA"
                        } else if (minusculouu === "2") {
                            databsj = "VOLTA"
                        } else if (minusculouu === "3") {
                            databsj = "IDA E VOLTA"
                        } else {
                            return reply('Envie uma opção valida!, 1, 2 ou 3')
                        }


                        automacdb3[usuarioautomacdb3].opc = databsj
                        automacdb3[usuarioautomacdb3].status = 11

                        await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');



                        if (setts.botao === 'sim') {

                            const interactiveMessage = {
                                interactiveMessage: {
                                    header: {
                                        title: 'Viagem',
                                        subtitle: ' ',
                                        hasMediaAttachment: false
                                    },
                                    body: { text: `Aluno ou Carona?` },

                                    footer: { text: 'Desenvolvido Por Gsdev 84991661252' },
                                    nativeFlowMessage: {
                                        buttons: [{
                                            name: "quick_reply",
                                            buttonParamsJson: JSON.stringify({
                                                "display_text": 'Aluno',
                                                "id": 'aluno',
                                                "disabled": false
                                            })
                                        }, {
                                            name: "quick_reply",
                                            buttonParamsJson: JSON.stringify({
                                                "display_text": 'Carona',
                                                "id": 'carona',
                                                "disabled": false
                                            })
                                        }],
                                        messageParamsJson: ''
                                    }
                                }
                            }


                            await conn.relayMessage(from, interactiveMessage, {})

                        } else { await reply('Aluno ou carona?') }



                    } else if (statusdb === 11) {
                        if (minusculouu != 'aluno' && minusculouu != 'carona') return reply('Aluno ou carona?')

                        if (minusculouu === 'aluno') {
                            automacdb3[usuarioautomacdb3].status = 22

                            await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');
                            await reply('Marque o @ dele ou coloque o numero')
                        } else {
                            automacdb3[usuarioautomacdb3].status = 3

                            await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');
                            await reply('Qual o nome da pessoa?')
                        }

                    } else if (statusdb === 22) {
                        const mentioned = m.message?.extendedTextMessage?.contextInfo?.mentionedJid

                        let target = (mentioned && mentioned[0]) ? mentioned[0] : body.replace(/[^0-9]/g, '');
                        if (!target || target === '' || target === null) return reply('Marque alguém, Marque alguma mensagem ou retorne um número válido que esteja no WhatsApp')
                        if (!mentioned || !mentioned[0]) {
                            let [targetResult] = await conn.onWhatsApp(target);
                            if (!targetResult?.exists) return reply('Marque alguém, Marque alguma mensagem ou retorne um número válido que esteja no WhatsApp');
                        }
                        const usuarioeregistrado = listaca.usuarios.some(user => user.id === (targetResult ? targetResult.jid : `${target.replace(/[^0-9]/g, '')}@lid`) || user.lid === (targetResult ? targetResult.jid : `${target.replace(/[^0-9]/g, '')}@lid`));

                        if (!usuarioeregistrado) return reply('Hmm... Parece que este número não é registrado\nPara sair escreva: sair');


                        const viagemmmma = JSON.parse(fs.readFileSync('./Dados/viagem.json'));

                        const diaui = automacdb3[usuarioautomacdb3].dia

                        if (!viagemmmma.dia[diaui]) {
                            viagemmmma.dia[diaui] = [];
                        }

                        const existevotoaq = viagemmmma.dia[diaui].findIndex(item => item.id === (targetResult ? targetResult.jid : `${target.replace(/[^0-9]/g, '')}@lid`));

                        if (existevotoaq >= 0) return reply('Hmm... Parece que este número já foi incluido da lista\nPara sair escreva: sair');

                        automacdb3[usuarioautomacdb3].status = 5
                        automacdb3[usuarioautomacdb3].userlista = true
                        automacdb3[usuarioautomacdb3].userdados = { id: (targetResult ? targetResult.jid : `${target.replace(/[^0-9]/g, '')}@lid`) }


                        await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');

                        const userdata = listaca.usuarios.find(usuario => usuario.id === (targetResult ? targetResult.jid : `${target.replace(/[^0-9]/g, '')}@lid`) || usuario.lid === (targetResult ? targetResult.jid : `${target.replace(/[^0-9]/g, '')}@lid`))

                        if (setts.botao === 'sim') {

                            const interactiveMessage = {
                                interactiveMessage: {
                                    header: {
                                        title: 'Viagem',
                                        subtitle: ' ',
                                        hasMediaAttachment: false
                                    },
                                    body: { text: `*Os dados estão corretos?*\n\nNome: ${userdata.nome}\nUniversidade: ${userdata.univ}\n${automacdb3[usuarioautomacdb3].opc}` },

                                    footer: { text: 'Desenvolvido Por Gsdev 84991661252' },
                                    nativeFlowMessage: {
                                        buttons: [{
                                            name: "quick_reply",
                                            buttonParamsJson: JSON.stringify({
                                                "display_text": 'Sim',
                                                "id": 'sim',
                                                "disabled": false
                                            })
                                        }, {
                                            name: "quick_reply",
                                            buttonParamsJson: JSON.stringify({
                                                "display_text": 'Não',
                                                "id": 'nao',
                                                "disabled": false
                                            })
                                        }],
                                        messageParamsJson: ''
                                    }
                                }
                            }


                            await conn.relayMessage(from, interactiveMessage, {})

                        } else {
                            await reply(`*Os dados estão corretos?*\n\nNome: ${userdata.nome}\nUniversidade: ${userdata.univ}\n${automacdb3[usuarioautomacdb3].opc}`)
                        }

                    } else if (statusdb === 3) {
                        if (minusculouu === '' || minusculouu === undefined || minusculouu === null || minusculouu.length < 1) return reply('Escreva o nome da Pessoa');

                        automacdb3[usuarioautomacdb3].nome = body.trim()
                        automacdb3[usuarioautomacdb3].status = 4

                        await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');
                        await reply('Qual universidade ou local?')

                    } else if (statusdb === 4) {

                        if (minusculouu === '' || minusculouu === undefined || minusculouu === null || minusculouu.length < 2) return reply('Em caso de aluno colocar universidade\nem caso de carona colocar carona');

                        automacdb3[usuarioautomacdb3].univ = body.trim()
                        automacdb3[usuarioautomacdb3].status = 5

                        await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');

                        if (setts.botao === 'sim') {

                            const interactiveMessage = {
                                interactiveMessage: {
                                    header: {
                                        title: 'Viagem',
                                        subtitle: ' ',
                                        hasMediaAttachment: false
                                    },
                                    body: { text: `*Os dados estão corretos?*\n\nNome: ${automacdb3[usuarioautomacdb3].nome}\nUniversidade: ${automacdb3[usuarioautomacdb3].univ}\n${automacdb3[usuarioautomacdb3].opc}` },

                                    footer: { text: 'Desenvolvido Por Gsdev 84991661252' },
                                    nativeFlowMessage: {
                                        buttons: [{
                                            name: "quick_reply",
                                            buttonParamsJson: JSON.stringify({
                                                "display_text": 'Sim',
                                                "id": 'sim',
                                                "disabled": false
                                            })
                                        }, {
                                            name: "quick_reply",
                                            buttonParamsJson: JSON.stringify({
                                                "display_text": 'Não',
                                                "id": 'nao',
                                                "disabled": false
                                            })
                                        }],
                                        messageParamsJson: ''
                                    }
                                }
                            }


                            await conn.relayMessage(from, interactiveMessage, {})

                        } else {
                            await reply(`*Os dados estão corretos?*\n\nNome: ${automacdb3[usuarioautomacdb3].nome}\nUniversidade: ${automacdb3[usuarioautomacdb3].univ}\n${automacdb3[usuarioautomacdb3].opc}`)
                        }
                    } else if (statusdb === 5) {

                        if (minusculouu === 'sim') {
                            automacdb3[usuarioautomacdb3].fim = 1

                            await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');


                            if (setts.botao === 'sim') {

                                const interactiveMessage = {
                                    interactiveMessage: {
                                        header: {
                                            title: 'Viagem',
                                            subtitle: ' ',
                                            hasMediaAttachment: false
                                        },
                                        body: { text: `Deseja adicionar outra pessoa na lista?` },

                                        footer: { text: 'Desenvolvido Por Gsdev 84991661252' },
                                        nativeFlowMessage: {
                                            buttons: [{
                                                name: "quick_reply",
                                                buttonParamsJson: JSON.stringify({
                                                    "display_text": 'Sim',
                                                    "id": 'sim',
                                                    "disabled": false
                                                })
                                            }, {
                                                name: "quick_reply",
                                                buttonParamsJson: JSON.stringify({
                                                    "display_text": 'Não',
                                                    "id": 'nao',
                                                    "disabled": false
                                                })
                                            }],
                                            messageParamsJson: ''
                                        }
                                    }
                                }


                                await conn.relayMessage(from, interactiveMessage, {})

                            } else {
                                reply('Deseja adicionar outra pessoa na lista?')
                            }
                        } else if (minusculouu === 'nao') {
                            automacdb3[usuarioautomacdb3] = { id: sender, status: 1, fim: 0, nome: '', univ: '', opc: "", dia: "", userlista: false, userdados: {} }

                            await fs.writeFileSync('./Dados/pendente3.json', JSON.stringify(automacdb3, null, 2) + '\n');

                            await reply(`Ok, vamos reiniciar....`);
                            await sleep(2000)

                            if (setts.botao === 'sim') {

                                const interactiveMessage = {
                                    interactiveMessage: {
                                        header: {
                                            title: 'Viagem',
                                            subtitle: ' ',
                                            hasMediaAttachment: false
                                        },
                                        body: { text: "Para qual dia?" },

                                        footer: { text: 'Desenvolvido Por Gsdev 84991661252' },
                                        nativeFlowMessage: {
                                            buttons: [{
                                                name: "quick_reply",
                                                buttonParamsJson: JSON.stringify({
                                                    "display_text": 'Hoje',
                                                    "id": 'hoje',
                                                    "disabled": false
                                                })
                                            }, {
                                                name: "quick_reply",
                                                buttonParamsJson: JSON.stringify({
                                                    "display_text": 'Amanhã',
                                                    "id": 'amanha',
                                                    "disabled": false
                                                })
                                            }],
                                            messageParamsJson: ''
                                        }
                                    }
                                }


                                await conn.relayMessage(from, interactiveMessage, {})

                            } else {
                                await conn.sendMessage(from, { text: 'Para qual dia? hoje ou amanhã' }, { quoted: m })
                            }

                        } else {
                            reply('Apenas Sim ou Não\nEm caso de desistência escreva: sair')
                        }


                    }


                    return
                }

                if (!Isbloq && automacdb.findIndex((element) => element?.id === sender) >= 0 && (type === 'conversation' || type === 'extendedTextMessage' || type == 'templateButtonReplyMessage' || type == 'buttonsResponseMessage')) {
                    let minusculouu = body.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, "")
                    const usuarioautomacdb = automacdb.findIndex((element) => element?.id === sender);
                    let statusdb = automacdb[usuarioautomacdb].status

                    if (minusculouu === 'cancelar' ||
                        minusculouu === 'sair' ||
                        minusculouu === 'parar' ||
                        minusculouu === 'cancela' ||
                        minusculouu === 'para' ||
                        minusculouu === 'anular' ||
                        minusculouu === 'fechar' ||
                        minusculouu === 'finalizar' ||
                        minusculouu === 'finalize' ||
                        minusculouu === 'encerrar' ||
                        minusculouu === 'encerre' ||
                        minusculouu === 'fecha' ||
                        minusculouu === 'exit' ||
                        minusculouu === 'anula' ||
                        minusculouu === 'desistir' ||
                        minusculouu === 'desisto') {
                        automacdb.splice(usuarioautomacdb, 1);
                        await fs.writeFileSync('./Dados/pendente.json', JSON.stringify(automacdb, null, 2) + '\n');
                        return reply("Registro encerrado com sucesso.")
                    }


                    if (automacdb[usuarioautomacdb].fim === 1) {

                        if (minusculouu === 'sim' || minusculouu === 's' || minusculouu === 'ss' || minusculouu === 'ok' || minusculouu === 'simm' || minusculouu === 'simmm' || minusculouu === 'certo' || minusculouu === "correto" || minusculouu === "positivo") {

                            const lista = JSON.parse(fs.readFileSync('./Dados/lista.json'));
                            lista.usuarios.push({ id: automacdb[usuarioautomacdb].id, lid: automacdb[usuarioautomacdb].id, nome: automacdb[usuarioautomacdb].nome, univ: automacdb[usuarioautomacdb].univ })
                            await fs.writeFileSync('./Dados/lista.json', JSON.stringify(lista, null, 2) + '\n');

                            automacdb.splice(usuarioautomacdb, 1);
                            await fs.writeFileSync('./Dados/pendente.json', JSON.stringify(automacdb, null, 2) + '\n');

                            await reply(`Cadastro concluido com sucesso!!`);

                        } else if (minusculouu === 'nao' || minusculouu === 'n' || minusculouu === 'nn') {

                            automacdb[usuarioautomacdb] = { id: sender, status: 1, fim: 0, nome: '', univ: '' }

                            await fs.writeFileSync('./Dados/pendente.json', JSON.stringify(automacdb, null, 2) + '\n');

                            await reply(`Ok, vamos reiniciar....`);
                            await sleep(2000)
                            await conn.sendMessage(from, { text: 'Qual seu nome e sobrenome?' }, { quoted: m })

                        } else {
                            reply('Apenas sim ou não, caso queira desistir so escrever: sair.')

                        }

                    } else if (statusdb === 1) {
                        if (txtminuscullo === '' || txtminuscullo === undefined || txtminuscullo === null || txtminuscullo.length < 2) return reply('Escreva o seu nome e sobrenome.');

                        const partesNome = body.trim().split(/\s+/);
                        if (partesNome.length < 1 || partesNome.length > 2) return reply("❌ Escreva apenas seu *nome* e *sobrenome*.\n\nExemplo válido: *Lucrécio Silva*");

                        let nomeFormatado = body.trim().split(' ').map(palavra => palavra.charAt(0).toUpperCase() + palavra.slice(1).toLowerCase()).join(' ');

                        automacdb[usuarioautomacdb].nome = nomeFormatado

                        automacdb[usuarioautomacdb].status = 2

                        await fs.writeFileSync('./Dados/pendente.json', JSON.stringify(automacdb, null, 2) + '\n');
                        await reply('Qual a sua Universidade(ABREVIADA)?')

                    } else if (statusdb === 2) {

                        if (txtminuscullo === '' || txtminuscullo === undefined || txtminuscullo === null || txtminuscullo.length < 2) return reply('Qual a sua Universidade(ABREVIADA)?');
                        const partesNome = body.trim().split(/\s+/);
                        if (partesNome.length < 1 || partesNome.length > 1) return reply("❌ Escreva apenas a sua universidade abreviada.\n\nExemplo válido: *UNI-RN*");
                        automacdb[usuarioautomacdb].univ = body.trim().toUpperCase()
                        automacdb[usuarioautomacdb].fim = 1

                        await fs.writeFileSync('./Dados/pendente.json', JSON.stringify(automacdb, null, 2) + '\n');
                        if (setts.botao === 'sim') {

                            const interactiveMessage = {
                                interactiveMessage: {
                                    header: {
                                        title: '*Seus dados estão corretos?*',
                                        subtitle: ' ',
                                        hasMediaAttachment: false
                                    },
                                    body: { text: `CONFIRA SEU CADASTRO\nNome: ${automacdb[usuarioautomacdb].nome}\nUniversidade: ${automacdb[usuarioautomacdb].univ}` },

                                    footer: { text: 'Desenvolvido Por Gsdev 84991661252' },
                                    nativeFlowMessage: {
                                        buttons: [{
                                            name: "quick_reply",
                                            buttonParamsJson: JSON.stringify({
                                                "display_text": 'Sim',
                                                "id": 'sim',
                                                "disabled": false
                                            })
                                        }, {
                                            name: "quick_reply",
                                            buttonParamsJson: JSON.stringify({
                                                "display_text": 'Não',
                                                "id": 'nao',
                                                "disabled": false
                                            })
                                        }],
                                        messageParamsJson: ''
                                    }
                                }
                            }


                            await conn.relayMessage(from, interactiveMessage, {})

                        } else {

                            await reply(`*Seus dados estão corretos?*\n\nCONFIRA SEU CADASTRO\nNome: ${automacdb[usuarioautomacdb].nome}\nUniversidade: ${automacdb[usuarioautomacdb].univ}`)
                        }
                    }


                    return
                }


                switch (command) {
                    case 'ajuda':
                    case 'menu':
                    case 'comandos': {
                        let mensagemAjuda = `*📜 Lista de Comandos nominais 📜*\n\n`;

                        mensagemAjuda += `📌 cadastrar\n*Registra um novo usuário*\n\n`;
                        mensagemAjuda += `📌 remover\n*Remove um usuário da lista de viagem*\n\n`;
                        mensagemAjuda += `📌 adicionar\n*Adiciona um usuário à lista de viagem*\n\n\n`;

                        mensagemAjuda += `*📜 Comandos com acionador 📜*\n\n`;
                        mensagemAjuda += `📌 ${prefixo}ajuda\n*Exibe esta lista de comandos*\n\n`;
                        mensagemAjuda += `📌 ${prefixo}deletar (@usuário ou número)\n*Remove um usuário da lista de cadastro*\n\n`;
                        mensagemAjuda += `📌 ${prefixo}deletarinativos\n*Remove todos alunos inativos da lista de cadastros*\n\n`;
                        mensagemAjuda += `📌 ${prefixo}lista (hoje | amanhã)*\n*Exibe a enquete de viagem*\n\n`;
                        mensagemAjuda += `📌 ${prefixo}relatorio (ontem | hoje | amanhã)\n*Exibe o relatório de viagens*\n\n`;
                        mensagemAjuda += `📌 ${prefixo}listaestudantes\n*Exibe o relatório de estudantes cadastrados*\n\n`;

                        reply(mensagemAjuda);

                    }

                        break

                    case 'listaestudantes': {
                        if (!isGroupAdmins) return reply('Apenas admins podem usar este comando!')
                        if (listaca.usuarios.length === 0) {
                            reply('❗ Nenhum estudante registrado.');
                        } else {
                            let mensagemUsuarios = `*📋 Lista de Estudantes 📋*\n\n`;
                            listaca.usuarios.forEach(usuario => {
                                mensagemUsuarios += `📌 *${usuario.nome}* (${usuario.univ})\n`;
                            });
                            reply(mensagemUsuarios);
                        }
                    }
                        break

                    case 'deletarinativos': {
                        if (!isGroupAdmins) return reply('Apenas admins podem usar este comando!')

                        let removedUserIds = [];

                        if (groupMembers.length > 0) {
                            listaca.usuarios = listaca.usuarios.filter(usuario => {
                                const isUserInGroup = groupMembers.some(member => member.id === usuario.id);

                                if (!isUserInGroup) {
                                    removedUserIds.push(usuario.id);
                                }

                                return isUserInGroup;
                            });
                            await fs.writeFileSync('./Dados/lista.json', JSON.stringify(listaca, null, 2) + '\n');

                        } else {
                            reply("Lista de membros está vazio. Nenhum usuário foi removido.");
                        }

                        if (removedUserIds.length > 0) {
                            reply(`${removedUserIds.length} Aluno(s) removidos\n\n${removedUserIds.map(us => "@" + (us.split("@")[0]) || "").join(", ")}`, removedUserIds)
                        } else {
                            reply('Nenhum Aluno Inativo para remover.')
                        }

                    }
                        break

                    case 'deletar': {
                        if (!isGroupAdmins) return reply('Apenas admins podem usar este comando!')

                        const quotedd = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;
                        if (quotedd) {
                            quotedd.sender = m.message?.extendedTextMessage?.contextInfo?.participant.split(":")[0] || m.message?.extendedTextMessage?.contextInfo?.participant;
                        }
                        const mentioned = m.message?.extendedTextMessage?.contextInfo?.mentionedJid

                        let target = (mentioned && mentioned[0]) ? mentioned[0] : quotedd ? quotedd.sender : body.replace(/[^0-9]/g, '');
                        if (!target || target === '' || target === null) return reply('Marque alguém, Marque alguma mensagem ou retorne um número válido que esteja no WhatsApp')
                        if (!mentioned || !mentioned[0]) {
                            let [targetResult] = await conn.onWhatsApp(target);
                            if (!targetResult?.exists) return reply('Marque alguém, Marque alguma mensagem ou retorne um número válido que esteja no WhatsApp');
                        }
                        const usuarioregistradocad = listaca.usuarios.some(user => user.id === (targetResult ? targetResult.jid : `${target.replace(/[^0-9]/g, '')}@lid`) || user.lid === (targetResult ? targetResult.lid : `${target.replace(/[^0-9]/g, '')}@lid`));

                        if (usuarioregistradocad) {

                            reply(`@${targetResult?.jid?.split('@')[0]} removido(a) da lista de cadastro`, [(targetResult ? targetResult.jid : `${target.replace(/[^0-9]/g, '')}@lid`)]);
                            listaca.usuarios = listaca.usuarios.filter(user => user.id !== (targetResult ? targetResult.jid : `${target.replace(/[^0-9]/g, '')}@lid`));

                            await fs.writeFileSync('./Dados/lista.json', JSON.stringify(listaca, null, 2) + '\n');

                        } else {
                            reply('Usuário não encontrado na lista.');
                        }

                    }
                        break
                    case 'lista': {
                        if (txtcmd != 'amanha' && txtcmd != 'hj' && txtcmd != 'hoje') return reply('Hoje ou amanhã?')

                        let dataat;
                        if (txtcmd === 'amanha') {
                            dataat = moment().add(1, 'day');
                        } else {
                            dataat = moment();
                        }

                        const dia = dataat.format('DD');
                        const mes = dataat.format('MM');
                        const diaDaSemana = dataat.format('dddd');

                        const uu = await conn.sendMessage(from, {
                            poll: {
                                name: `*${diaDaSemana.charAt(0).toUpperCase() + diaDaSemana.slice(1)} ${dia}/${mes}*`,
                                values: [`IDA E VOLTA`, `IDA`, 'VOLTA'],
                                selectableCount: 1,
                            }
                        }, {
                            ephemeralExpiration: WA_DEFAULT_EPHEMERAL,
                        });

                        await conn.sendMessage(
                            from,
                            {
                                pin: {
                                    type: 1, // 0 to remove
                                    time: 86400,
                                    key: uu.key
                                }
                            })

                    }
                        break


                    case 'teste': {
                        if (txtcmd != 'amanha' && txtcmd != 'hj' && txtcmd != 'hoje') return reply('Hoje ou amanhã?')

                        let dataat;
                        if (txtcmd === 'amanha') {
                            dataat = moment().add(1, 'day');
                        } else {
                            dataat = moment();
                        }

                        const dia = dataat.format('DD');
                        const mes = dataat.format('MM');
                        const diaDaSemana = dataat.format('dddd');

                        const uu = await conn.sendMessage(from, {
                            poll: {
                                name: `*${diaDaSemana.charAt(0).toUpperCase() + diaDaSemana.slice(1)} ${dia}/${mes}*`,
                                values: [`TESTE`, `TESTE`, 'VOLTA'],
                                selectableCount: 1,
                            }
                        }, {
                            ephemeralExpiration: WA_DEFAULT_EPHEMERAL,
                        });

                    }
                        break

                    case 'relatorio':
                    case 'relacao': {
                        if (txtcmd != 'amanha' && txtcmd != 'ontem' && txtcmd != 'hj' && txtcmd != 'hoje') return reply('Ontem, Hoje ou Amanhã?')

                        const viagemm = JSON.parse(fs.readFileSync('./Dados/viagem.json'))
                        const viagemm2 = JSON.parse(fs.readFileSync('./Dados/viagem2.json'))

                        let dataq;

                        if (txtcmd === 'amanha') {
                            dataq = moment().add(1, 'day');
                        } else if (txtcmd === 'ontem') {
                            dataq = moment().subtract(1, 'day')
                        } else {
                            dataq = moment();
                        }

                        const dia = dataq.format('DD');
                        const mes = dataq.format('MM');
                        const diaDaSemana = dataq.format('dddd');

                        if (!viagemm.dia[`${dia + '/' + mes}`]) {
                            viagemm.dia[`${dia + '/' + mes}`] = [];
                            await fs.writeFileSync('./Dados/viagem.json', JSON.stringify(viagemm, null, 2) + '\n')

                            return reply('Ainda não possuo dados da viagem.')
                        }

                        if (!viagemm2.dia[`${dia + '/' + mes}`]) {
                            viagemm2.dia[`${dia + '/' + mes}`] = [];
                            await fs.writeFileSync('./Dados/viagem2.json', JSON.stringify(viagemm2, null, 2) + '\n')
                        }


                        const viagemmMembers = viagemm.dia[`${dia}/${mes}`].map((idd, index) => {
                            const usuario = listaca.usuarios.find(usuario => usuario.id === idd.id || usuario.lid === idd.id);
                            const nome = usuario ? usuario.nome : 'Usuário não encontrado';
                            const universidade = usuario ? usuario.univ : 'Universidade não encontrada';
                            return `${index + 1}. ${nome} (${universidade} ${idd.enquet})`;
                        }).join('\n');

                        const viagemm2Members = viagemm2.dia[`${dia}/${mes}`].map((item, index) => `${viagemm.dia[`${dia}/${mes}`].length + index + 1}. ${item.nome} (${item.univ} ${item.enquet})`).join('\n');
                        const idaCountTotal = viagemm.dia[`${dia}/${mes}`].filter(item => (item.enquet === 'IDA' || item.enquet === 'IDA E VOLTA')).length + viagemm2.dia[`${dia}/${mes}`].filter(item => (item.enquet === 'IDA' || item.enquet === 'IDA E VOLTA')).length;
                        const voltaCountTotal = viagemm.dia[`${dia}/${mes}`].filter(item => (item.enquet === 'VOLTA' || item.enquet === 'IDA E VOLTA')).length + viagemm2.dia[`${dia}/${mes}`].filter(item => (item.enquet === 'VOLTA' || item.enquet === 'IDA E VOLTA')).length;

                        const messg = await conn.sendMessage(from, { text: `*${diaDaSemana.charAt(0).toUpperCase() + diaDaSemana.slice(1)} ${dia}/${mes}*\n\n${viagemmMembers}\n${viagemm2Members}\n\nIDA: ${idaCountTotal}\nVOLTA: ${voltaCountTotal}` }, { quoted: mek });

                        await conn.sendMessage(
                            from,
                            {
                                pin: {
                                    type: 1, // 0 to remove
                                    time: 86400,
                                    key: messg.key
                                }
                            })
                    }
                        break

                }



            }
        } catch (err) {
            console.log(chalk.red("[ERRO] \n \n" + util.format(err)))
        }
    })

    conn.ev.on('connection.update', async ({ qr }) => {

        if (qr) {

            const qrcodedet = JSON.parse(fs.readFileSync('./config/config.json'))
            qrcodedet.code = qr
            qrcodedet.status = "offline"
            await fs.writeFileSync('./config/config.json', JSON.stringify(qrcodedet, null, 2) + '\n')
        }
    });

    conn.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update
        const qrcodedet = JSON.parse(fs.readFileSync('./config/config.json'))


        if (connection === 'close') {

            const shouldReconnect = new Boom(lastDisconnect?.error)?.output.statusCode

            if (shouldReconnect) {

                if (shouldReconnect == 428) {
                    console.log(chalk.red("╚» [!]"), chalk.keyword("red")("A Conexão caiu tentando Reconectar... ,"), chalk.yellow(`se não conectar execute o comando: sh reset.sh \n\n`))
                } else if (shouldReconnect == 401) {
                    console.error("A CONEXÂO DO BOT FOI DESCONECTADA, RELEIA O QRCODE DENOVO PARA CONECTAR")
                    await removeCreds()
                } else if (shouldReconnect == 515) {
                    console.log(chalk.red("╚» [!]"), chalk.red("Reiniciar necessario para estabilizar a conexão"))
                } else if (shouldReconnect == 440) {
                    return console.log(chalk.red("╚» [!]"), chalk.red("Reiniciando... Talvez Conflito de qrcode"))
                } else if (shouldReconnect == 503) {
                    console.log(chalk.red("╚» [!]"), chalk.red("ERRO DESCONHECIDO: 503"));
                } else if (shouldReconnect == 502) {
                    console.log(chalk.red("╚» [!]"), chalk.red("CONEXÃO QUERENDO CAIR, PROBLEMA NA REDE..."))
                } else {
                    console.log(chalk.red("╚» [!]"), chalk.red('Conexão Travada por: ', lastDisconnect?.error));
                }
                qrcodedet.status = 'offline'
                await fs.writeFileSync('./config/config.json', JSON.stringify(qrcodedet, null, 2) + '\n');

                startA()
            }

        } else if (connection === 'open') {

            console.log(chalk.magenta('\n'))
            console.log(chalk.green(" ╚» [!]"), chalk.keyword("green")("[ INFO ]"), chalk.yellow(`Conectado com Sucesso.`))
            console.log(chalk.green(" ╚» [!]"), chalk.keyword("green")("[ INFO ]"), chalk.yellow("Numero do Bot: " + conn.user.id.split(':')[0]))
            console.log(chalk.magenta(" ╚» [!]"), chalk.keyword("magenta")("[ BOT ]"), chalk.yellow('Versão: UNIVERSITARIOS 1.0\n\n'))

            qrcodedet.status = 'online'
            await fs.writeFileSync('./config/config.json', JSON.stringify(qrcodedet, null, 2) + '\n')


            async function ativo() {
                const fraseAleatoria = frasesAtivo[Math.floor(Math.random() * frasesAtivo.length)];
                const usuario = conn.user.id.split(':')[0] + "@s.whatsapp.net";

                await conn.sendMessage(usuario, { text: fraseAleatoria });
            }

            setInterval(ativo, 600000);

            async function msgauto() {
                const agorad = moment();
                const hora = agorad.hours();
                const minuto = agorad.minutes();
                const dianum = agorad.day();

                if (hora === 19 && minuto === 0 && dianum >= 0 && dianum < 5) {

                    const datanew = moment().add(1, 'day');
                    const dia = datanew.format('DD');
                    const mes = datanew.format('MM');
                    const diaDaSemana = datanew.format('dddd');

                    const messg = await conn.sendMessage(configgp.idgrupo, {
                        poll: {
                            name: `*${diaDaSemana.charAt(0).toUpperCase() + diaDaSemana.slice(1)} ${dia}/${mes}*`,
                            values: [`IDA E VOLTA`, `IDA`, 'VOLTA'],
                            selectableCount: 1,
                        }
                    }, {
                        ephemeralExpiration: WA_DEFAULT_EPHEMERAL,
                    });


                    await conn.sendMessage(
                        configgp.idgrupo,
                        {
                            pin: {
                                type: 1, // 0 to remove
                                time: 86400,
                                key: messg.key
                            }
                        })

                } else if (hora === 10 && minuto === 0 && dianum >= 1 && dianum < 6) {

                    const viagemm = JSON.parse(fs.readFileSync('./Dados/viagem.json'))
                    const viagemm2 = JSON.parse(fs.readFileSync('./Dados/viagem2.json'))
                    const listaca = JSON.parse(fs.readFileSync('./Dados/lista.json'));

                    const datanew2 = moment();
                    const dia2 = datanew2.format('DD');
                    const mes2 = datanew2.format('MM');
                    const diaDaSemana2 = datanew2.format('dddd');

                    if (!viagemm.dia[`${dia2 + '/' + mes2}`]) {
                        viagemm.dia[`${dia2 + '/' + mes2}`] = [];
                        await fs.writeFileSync('./Dados/viagem.json', JSON.stringify(viagemm, null, 2) + '\n')

                        return await conn.sendMessage(configgp.idgrupo, { text: 'RELATORIO DE HOJE INDISPONIVEL POR FALTA DE ALUNOS!!!' })
                    }

                    if (!viagemm2.dia[`${dia2 + '/' + mes2}`]) {
                        viagemm2.dia[`${dia2 + '/' + mes2}`] = [];
                        await fs.writeFileSync('./Dados/viagem2.json', JSON.stringify(viagemm2, null, 2) + '\n')
                    }

                    const viagemmMembers = viagemm.dia[`${dia2}/${mes2}`].map((idd, index) => {
                        const usuario = listaca.usuarios.find(usuario => usuario.id === idd.id || usuario.lid === idd.id);
                        const nome = usuario ? usuario.nome : 'Usuário não encontrado';
                        const universidade = usuario ? usuario.univ : 'Universidade não encontrada';
                        return `${index + 1}. ${nome} (${universidade} ${idd.enquet})`;
                    }).join('\n');

                    const viagemm2Members = viagemm2.dia[`${dia2}/${mes2}`].map((item, index) => `${viagemm.dia[`${dia2}/${mes2}`].length + index + 1}. ${item.nome} (${item.univ} ${item.enquet})`).join('\n');
                    const idaCountTotal = viagemm.dia[`${dia2}/${mes2}`].filter(item => (item.enquet === 'IDA' || item.enquet === 'IDA E VOLTA')).length + viagemm2.dia[`${dia2}/${mes2}`].filter(item => (item.enquet === 'IDA' || item.enquet === 'IDA E VOLTA')).length;
                    const voltaCountTotal = viagemm.dia[`${dia2}/${mes2}`].filter(item => (item.enquet === 'VOLTA' || item.enquet === 'IDA E VOLTA')).length + viagemm2.dia[`${dia2}/${mes2}`].filter(item => (item.enquet === 'VOLTA' || item.enquet === 'IDA E VOLTA')).length;
                    const mensagem = `*${diaDaSemana2.charAt(0).toUpperCase() + diaDaSemana2.slice(1)} ${dia2}/${mes2}*\n\n${viagemmMembers}\n${viagemm2Members}\n\nIDA: ${idaCountTotal}\nVOLTA: ${voltaCountTotal}`;

                    const aaau = await conn.sendMessage(configgp.idgrupo, { text: mensagem });

                    await conn.sendMessage(
                        configgp.idgrupo,
                        {
                            pin: {
                                type: 1, // 0 to remove
                                time: 86400,
                                key: aaau.key
                            }
                        })

                } else if (hora === 12 && minuto === 0 && dianum === 6) {
                    const objetoVazioviaj = { dia: {} };

                    const objetoVazio = {};

                    await fs.writeFileSync('./Dados/viagem2.json', JSON.stringify(objetoVazioviaj, null, 2));
                    await fs.writeFileSync('./Dados/viagem.json', JSON.stringify(objetoVazioviaj, null, 2));
                    await fs.writeFileSync('./Dados/enquetes.json', JSON.stringify(objetoVazio, null, 2));

                }
            }

            setInterval(msgauto, 60000);
        }
    })

    conn.ev.on('creds.update', saveCreds)


    conn.getGroupMetadataV2 = async (grupid, senders) => {
        const metada = groupCache.get(grupid);
        if (metada) {
            return metada
        } else {


            const metadtagp = await conn.groupMetadata(grupid)
            if (metadtagp) {
                groupCache.set(grupid, metadtagp)

                return metadtagp
            } else {
                throw new Error("Erro ao obter metadata do grupo");
            }

        }
    };



    conn.killSession = async () => {

        await removeCreds()
        conn.ev.removeAllListeners()
        await conn.end()
        startA()
    }



    conn.reiniciarsession = async () => {
        conn.ev.removeAllListeners()
        await conn.end()
        startA()
    }


    return conn
}

startA()

app.use((req, res, next) => {
    res.status(401).send(
        "<h1>Page not found on the server</h1>")
})

app.listen(config.port, '127.0.0.1', () => {
    console.log(`Aplicativo rodando em: http://localhost:${config.port}`);

});

