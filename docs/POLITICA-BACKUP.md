# Política de backup (descreve o comportamento do código 3.8.6)

- **O quê:** perfis dos sistemas (`%LOCALAPPDATA%\Lunor\perfis`).
- **Onde:** `%LOCALAPPDATA%\Lunor\backup`, arquivos `lunor-dados-*`.
- **Quando:** automático a cada 24 h com o Launcher aberto, e manual pela tela de backups.
- **Retenção:** últimos **7** backups; os mais antigos são apagados (poda).
- **Criptografia:** AES-GCM com chave aleatória guardada no cofre do sistema (Windows Credential Manager/DPAPI).
- **Restauração:** pela tela de backups; substitui os perfis pelo conteúdo do arquivo.

## Limitações a comunicar ao cliente
- O backup fica **na mesma máquina**. Se o disco morrer ou o Windows for reinstalado, backup e chave se perdem juntos. Recomendar cópia externa.
- Restaurar em **outra máquina** exige a mesma chave do cofre — hoje não há exportação de chave. (Pendente de produto.)
- RPO: até 24 h. RTO: não medido (teste pendente).
