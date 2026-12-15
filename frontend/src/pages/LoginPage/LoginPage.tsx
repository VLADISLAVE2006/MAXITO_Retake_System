import { useState } from "react";
import { Alert, Button, Card, Form, Input } from "antd";
import { ApiError } from "@/api";
import "./LoginPage.scss";

interface LoginPageProps {
  onLogin: (email: string, password: string) => Promise<void>;
}

interface LoginFormValues {
  email: string;
  password: string;
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFinish(values: LoginFormValues) {
    setError(null);
    setSubmitting(true);
    try {
      await onLogin(values.email.trim(), values.password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось выполнить вход");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <Card className="login-card">
        <h1>Вход в сервис пересдач</h1>
        <p className="login-subtitle">Используйте университетскую учётную запись</p>
        {error && <Alert type="error" message={error} showIcon className="login-alert" />}
        <Form<LoginFormValues> layout="vertical" onFinish={handleFinish} requiredMark={false}>
          <Form.Item
            label="Email"
            name="email"
            rules={[{ required: true, message: "Введите email" }]}
          >
            <Input type="email" placeholder="Введите email" autoComplete="username" />
          </Form.Item>
          <Form.Item
            label="Пароль"
            name="password"
            rules={[{ required: true, message: "Введите пароль" }]}
          >
            <Input.Password placeholder="Введите пароль" autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={submitting} block size="large">
            Войти
          </Button>
        </Form>
      </Card>
    </div>
  );
}
