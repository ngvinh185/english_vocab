"""Local-only HTTP service. No database secret or Anthropic API key is needed."""
import asyncio
import json
import os
import sys
import tempfile
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.request import Request,urlopen
from urllib.error import HTTPError,URLError
from gateway import Gateway,AccessError

SUPABASE_URL='https://xzzykfcptssoeqibkznp.supabase.co'
PUBLISHABLE_KEY='sb_publishable_O-cueA4Ovl6nHLUO8s3vRQ_sr4Dk7mB'
ROOT=Path(__file__).resolve().parent.parent
PORT=8787

def cloud_json(path,token,method='GET'):
    request=Request(SUPABASE_URL+path,method=method,data=b'{}' if method=='POST' else None,
        headers={'apikey':PUBLISHABLE_KEY,'Authorization':'Bearer '+token,'Content-Type':'application/json'})
    try:
        with urlopen(request,timeout=10) as response: return json.loads(response.read(1048576))
    except HTTPError as error:
        if error.code in (401,403): raise AccessError(401,'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.') from None
        raise AccessError(503,'Chưa xác thực được với Supabase. Thử lại sau.') from None
    except (URLError,TimeoutError,ValueError): raise AccessError(503,'Chưa kết nối được dịch vụ xác thực.') from None

def verify_identity(token):
    user=cloud_json('/auth/v1/user',token)
    return {'id':user.get('id'),'admin':cloud_json('/rest/v1/rpc/is_current_admin',token,'POST') is True}

def tutor(action,prompt):
    from claude_agent_sdk import query,ClaudeAgentOptions,AssistantMessage,TextBlock,ResultMessage
    instructions={
        'explain':'Giải thích đúng từ hoặc cụm từ người dùng hỏi theo ngữ cảnh bằng tiếng Việt. Với từ đó, nêu nghĩa, loại từ và các cấu trúc thường đi kèm khi phù hợp: giới từ, to-infinitive, V-ing, tân ngữ hoặc mệnh đề. Mỗi mẫu có nghĩa, ví dụ tiếng Anh và bản dịch riêng. Chỉ nêu mẫu thực sự phù hợp; không tự gắn giới từ hay mẫu động từ tùy ý.',
        'lesson':'Soạn bài đọc tiếng Anh nguyên bản theo ngữ cảnh công việc/đời sống, kèm bản dịch Việt, từ vựng và câu hỏi có đáp án. Không tự nhận là đề ETS.',
        'feedback':'Góp ý bài viết theo nhiệm vụ, ngữ pháp, từ vựng và mạch lạc. Nêu ví dụ sửa và lý do. Không bịa điểm thi hay nhận xét phát âm từ văn bản.'
    }
    async def run():
        with tempfile.TemporaryDirectory(prefix='lexilane-tutor-') as directory:
            options=ClaudeAgentOptions(
                tools=[],allowed_tools=[],mcp_servers={},strict_mcp_config=True,
                permission_mode='dontAsk',setting_sources=[],skills=[],plugins=[],
                system_prompt='Bạn là trợ lý học tiếng Anh riêng của chủ LexiLane. Chỉ tạo nội dung văn bản. '+instructions[action],
                max_turns=1,cwd=directory,cli_path=CONFIG.get('claude_cli') or None,
                verbatim_prompts=True,extra_args={'no-session-persistence':None},
                env={'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1'})
            fragments=[]
            async with asyncio.timeout(150):
                async for message in query(prompt=prompt,options=options):
                    if isinstance(message,AssistantMessage):
                        fragments.extend(block.text for block in message.content if isinstance(block,TextBlock))
                    elif isinstance(message,ResultMessage) and message.is_error:
                        raise AccessError(502,'Claude chưa trả lời được. Kiểm tra đăng nhập và hạn mức Claude Code trên máy.')
            if not fragments: raise AccessError(502,'Claude chưa trả về nội dung. Kiểm tra Claude Code trên máy.')
            return '\n\n'.join(fragments)[:60000]
    return asyncio.run(run())

class Handler(BaseHTTPRequestHandler):
    server_version='LexiLaneLocal/1'
    def log_message(self,*args): pass  # Never log tokens, prompts or responses.
    def setup(self):
        super().setup();self.connection.settimeout(10)
    def origin_allowed(self):
        return self.headers.get('Origin') in GATEWAY.origins and self.headers.get('Host') in {'127.0.0.1:8787','localhost:8787'}
    def reply(self,status,payload):
        data=json.dumps(payload,ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        if self.origin_allowed():
            self.send_header('Access-Control-Allow-Origin',self.headers['Origin'])
            self.send_header('Vary','Origin')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers();self.wfile.write(data)
    def do_OPTIONS(self):
        if not self.origin_allowed(): return self.reply(403,{'error':'Nguồn truy cập không hợp lệ.'})
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin',self.headers['Origin'])
        self.send_header('Access-Control-Allow-Methods','POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers','Authorization, Content-Type')
        self.send_header('Access-Control-Allow-Private-Network','true')
        self.send_header('Vary','Origin');self.send_header('Content-Length','0');self.end_headers()
    def do_GET(self): self.reply(404,{'error':'Không có đường dẫn này.'})
    def do_POST(self):
        try:
            if not self.origin_allowed(): raise AccessError(403,'Nguồn truy cập không hợp lệ.')
            if self.path!='/ask': raise AccessError(404,'Không có đường dẫn này.')
            if self.headers.get('Transfer-Encoding'): raise AccessError(400,'Yêu cầu không hợp lệ.')
            if self.headers.get_content_type()!='application/json': raise AccessError(415,'Yêu cầu phải là JSON.')
            length=int(self.headers.get('Content-Length','0'))
            if not 0<length<=65536: raise AccessError(413,'Yêu cầu quá lớn hoặc rỗng.')
            auth=self.headers.get('Authorization','')
            if not auth.startswith('Bearer '): raise AccessError(401,'Cần đăng nhập trước khi dùng trợ lý.')
            payload=json.loads(self.rfile.read(length))
            self.reply(200,GATEWAY.ask(self.headers['Origin'],auth[7:],payload))
        except AccessError as error: self.reply(error.status,{'error':str(error)})
        except TimeoutError: self.reply(504,{'error':'Trợ lý đã hết thời gian chờ. Kiểm tra kết nối Claude Code rồi thử lại.'})
        except ValueError: self.reply(400,{'error':'Không đọc được yêu cầu. Thử lại.'})
        except (BrokenPipeError,ConnectionResetError): pass
        except Exception: self.reply(503,{'error':'Trợ lý chưa sẵn sàng. Kiểm tra Claude Code và gói SDK trên máy.'})

if __name__=='__main__':
    config_path=ROOT/'.local'/'sdk-config.json'
    if not config_path.exists(): sys.exit('Thiếu .local/sdk-config.json. Xem bridge/README.md.')
    CONFIG=json.loads(config_path.read_text(encoding='utf-8-sig'))
    if not CONFIG.get('owner_id') or not CONFIG.get('origins'): sys.exit('Cần owner_id và danh sách origins chính xác.')
    if any(os.environ.get(key) for key in ['ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','CLAUDE_CODE_USE_BEDROCK','CLAUDE_CODE_USE_VERTEX','CLAUDE_CODE_USE_FOUNDRY']):
        sys.exit('Bridge chỉ dùng phiên Claude Code cá nhân. Gỡ biến môi trường API/provider trước khi chạy để tránh phát sinh phí ngoài ý muốn.')
    try: import claude_agent_sdk
    except ImportError: sys.exit('Chưa cài claude-agent-sdk. Xem bridge/README.md.')
    if '--check-sdk' in sys.argv:
        try:
            print(tutor('explain','Nêu cấu trúc thường gặp của decide, enjoy, depend và prevent. Mỗi từ một mẫu đúng, nghĩa tiếng Việt và một ví dụ ngắn.'),flush=True)
        except Exception as error:
            print('SDK check failed: '+type(error).__name__,file=sys.stderr)
            sys.exit(1)
        sys.exit(0)
    GATEWAY=Gateway(CONFIG['owner_id'],CONFIG['origins'],verify_identity,tutor)
    print('LexiLane SDK: http://127.0.0.1:8787 — chỉ chủ website, Ctrl+C để dừng.',flush=True)
    try: ThreadingHTTPServer(('127.0.0.1',PORT),Handler).serve_forever()
    except KeyboardInterrupt: pass
