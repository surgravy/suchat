fx_version 'cerulean'
game 'gta5'
lua54 'yes'

author 'Suburban Upfitters'
version '1.0.0'
description 'Suburban Upfitters Chat (su-chat): /do bubbles + RP chat commands. Optional: setr chat_theme suChat for bundled chat skin.'

dependency 'chat'

client_script 'client.js'
server_script 'server.js'

file 'config.json'
file 'theme/chat.css'

chat_theme 'suChat' {
  styleSheet = 'theme/chat.css',
}
