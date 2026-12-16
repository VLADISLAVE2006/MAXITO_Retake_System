import { useUnreadNotifications } from "./useUnreadNotifications";
import { useStudentGroup } from "./useStudentGroup";
import { Alert, Avatar, Badge, Breadcrumb, Button, Card, Flex, Spin, Typography } from "antd";
import { Bell, LogOut, UserRound, UsersRound } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { useSession } from "@/api/sessionContext";
import type { CurrentUserRead } from "@/api/types";
import "./ProfilePage.scss";

const roles = { student: "Студент", teacher: "Преподаватель", admin: "Администратор" };

function StudentDetails() {
  const { group, failed } = useStudentGroup();
  if (failed) return <Alert type="warning" title="Не удалось загрузить группу" showIcon />;
  return (
    <Flex align="center" gap={12}>
      <UsersRound aria-hidden size={18} />
      Группа<Typography.Text type="secondary">{group ?? <Spin size="small" />}</Typography.Text>
    </Flex>
  );
}

function NotificationLink() {
  const unread = useUnreadNotifications();
  return (
    <Link
      className="profile-bell"
      to="/notifications"
      aria-label={unread ? "Уведомления, есть непрочитанные" : "Уведомления"}
      title="Уведомления"
    >
      <Badge dot={unread}>
        <Bell size={14} aria-hidden />
      </Badge>
    </Link>
  );
}

export function ProfilePage({ user }: { user: CurrentUserRead }) {
  const { logout } = useSession();
  const navigate = useNavigate();
  const initials = user.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
  const student = user.role === "student";
  const title = "Профиль";
  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        aria-label="Хлебные крошки"
        items={[{ title, "aria-current": "page" }]}
      />
      <Flex vertical gap={16} className="account-page profile-page">
        <Flex align="center" justify="space-between">
          <h1>{title}</h1>
          <NotificationLink />
        </Flex>
        <Flex gap={16} align="center" className="profile-identity">
          <Avatar size={52} shape="square" aria-hidden>
            {initials}
          </Avatar>
          <div>
            <h2>{user.full_name}</h2>
            <Typography.Text type="secondary">{user.email}</Typography.Text>
          </div>
        </Flex>
        <div className="profile-details">
          <Card>
            <Flex gap={12} align="center">
              <UserRound size={18} aria-hidden />
              {roles[user.role]}
            </Flex>
          </Card>
          {student && (
            <Card>
              <StudentDetails />
            </Card>
          )}
        </div>
        <Button
          block
          danger
          icon={<LogOut size={18} aria-hidden />}
          onClick={() => {
            logout();
            void navigate("/", { replace: true });
          }}
        >
          Выйти из аккаунта
        </Button>
      </Flex>
    </>
  );
}
