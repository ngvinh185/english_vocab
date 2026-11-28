import unittest
from gateway import Gateway, AccessError

OWNER='11111111-1111-4111-8111-111111111111'
ORIGIN='http://127.0.0.1:5300'

class GatewayAccessTests(unittest.TestCase):
    def make(self, identity=None):
        calls=[]
        def verify(token):
            if token!='valid': raise AccessError(401,'Invalid session')
            return identity or {'id':OWNER,'admin':True}
        def tutor(action,prompt):
            calls.append((action,prompt))
            return 'try to + V: cố gắng làm gì'
        return Gateway(OWNER,[ORIGIN],verify,tutor),calls

    def test_untrusted_page_cannot_use_local_subscription(self):
        gateway,calls=self.make()
        with self.assertRaises(AccessError) as error:
            gateway.ask('https://untrusted.example','valid',{'action':'explain','prompt':'try'})
        self.assertEqual(error.exception.status,403)
        self.assertEqual(calls,[])

    def test_invalid_session_and_other_user_are_rejected(self):
        gateway,calls=self.make()
        with self.assertRaises(AccessError): gateway.ask(ORIGIN,'invalid',{'action':'explain','prompt':'try'})
        gateway,calls=self.make({'id':'another-user','admin':True})
        with self.assertRaises(AccessError): gateway.ask(ORIGIN,'valid',{'action':'explain','prompt':'try'})
        self.assertEqual(calls,[])

    def test_owner_without_server_admin_role_is_rejected(self):
        gateway,calls=self.make({'id':OWNER,'admin':False})
        with self.assertRaises(AccessError): gateway.ask(ORIGIN,'valid',{'action':'explain','prompt':'try'})
        self.assertEqual(calls,[])

    def test_owner_can_ask_but_cannot_select_tools_or_send_unbounded_prompts(self):
        gateway,calls=self.make()
        self.assertIn('try to',gateway.ask(ORIGIN,'valid',{'action':'explain','prompt':'try'})['text'])
        for payload in [{'action':'shell','prompt':'execute'}, {'action':'explain','prompt':'x'*15001}, {'action':'explain','prompt':'try','tools':['Bash']}]:
            with self.assertRaises(AccessError): gateway.ask(ORIGIN,'valid',payload)
        self.assertEqual(len(calls),1)

if __name__=='__main__': unittest.main()
