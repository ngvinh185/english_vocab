"""Owner-only boundary between browser requests and the local Claude subscription."""
import threading
import time
from collections import deque

class AccessError(Exception):
    def __init__(self,status,message):
        super().__init__(message)
        self.status=status

class Gateway:
    def __init__(self,owner_id,origins,verify_identity,tutor):
        self.owner_id=owner_id
        self.origins=frozenset(origins)
        self.verify_identity=verify_identity
        self.tutor=tutor
        self.lock=threading.Lock()
        self.requests=deque()

    def ask(self,origin,token,payload):
        if origin not in self.origins or origin=='null': raise AccessError(403,'Nguồn truy cập không được cho phép.')
        if not token or len(token)>8192: raise AccessError(401,'Đăng nhập lại để dùng trợ lý.')
        if not isinstance(payload,dict) or set(payload)-{'action','prompt'}: raise AccessError(400,'Yêu cầu không hợp lệ.')
        action=payload.get('action');prompt=payload.get('prompt')
        if action not in {'explain','lesson','feedback'} or not isinstance(prompt,str) or not 1<=len(prompt.strip())<=15000: raise AccessError(400,'Chọn tác vụ hợp lệ và nội dung từ 1–15.000 ký tự.')
        identity=self.verify_identity(token)
        if identity.get('id')!=self.owner_id or identity.get('admin') is not True: raise AccessError(403,'Chức năng chỉ dành cho chủ website.')
        if not self.lock.acquire(blocking=False): raise AccessError(429,'Một yêu cầu đang chạy. Chờ kết quả rồi thử lại.')
        try:
            clock=time.monotonic()
            while self.requests and self.requests[0]<clock-3600: self.requests.popleft()
            if len(self.requests)>=20: raise AccessError(429,'Đã đạt giới hạn 20 yêu cầu mỗi giờ trên máy này.')
            self.requests.append(clock)
            return {'text':self.tutor(action,prompt.strip())}
        finally: self.lock.release()
