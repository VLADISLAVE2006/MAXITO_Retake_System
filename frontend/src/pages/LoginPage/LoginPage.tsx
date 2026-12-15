import { useState } from "react";
import { Alert, Button, Card, Form, Input, Space } from "antd";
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
  const [form] = Form.useForm<LoginFormValues>();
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

  function fillDemo(email: string) {
    form.setFieldsValue({ email, password: "DemoRetakes2026!" });
    setError(null);
  }

  return (
    <div className="login-page">
      <Card className="login-card">
        <h1>Вход в сервис пересдач</h1>
        <p className="login-subtitle">Используйте университетскую учётную запись</p>
        {error && <Alert type="error" message={error} showIcon className="login-alert" />}
        <Form form={form} layout="vertical" onFinish={handleFinish} requiredMark={false}>
          <Form.Item
            label="Email"
            name="email"
            rules={[{ required: true, message: "Введите email" }]}
          >
            <Input type="email" placeholder="student@example.invalid" autoComplete="username" />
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
        {import.meta.env.DEV && (
          <div className="login-demo">
            <span>Демо-доступ:</span>
            <Space size="small">
              <Button size="small" onClick={() => fillDemo("student@example.invalid")}>
                Студент
              </Button>
              <Button size="small" onClick={() => fillDemo("teacher@example.invalid")}>
                Преподаватель
              </Button>
            </Space>
          </div>
        )}
      </Card>
    </div>
  );
}
