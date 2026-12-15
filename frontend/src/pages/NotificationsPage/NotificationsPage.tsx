import { Alert, Breadcrumb, Button, Empty, Flex, Spin } from "antd";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router";
import type { NotificationRead } from "@/api/types";
import { addDaysIso, moscowToday } from "@/schedule";
import { useNotifications } from "./useNotifications";
import { NotificationContent } from "./NotificationContent";
import "./NotificationsPage.scss";

const dateLabel = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Moscow",
});
export function NotificationsPage({ student }: { student: boolean }) {
  const navigate = useNavigate();
  const { items, error, pending, markRead, retry } = useNotifications(student);
  const today = moscowToday();
  const yesterday = addDaysIso(today, -1);
  const days = new Map<string, NotificationRead[]>();
  for (const item of items ?? []) {
    const day = moscowToday(new Date(item.created_at));
    const group = days.get(day);
    if (group) group.push(item);
    else days.set(day, [item]);
  }

  return (
    <>
      <Breadcrumb
        className="breadcrumb"
        aria-label="Хлебные крошки"
        items={[
          { title: <Link to="/profile">Профиль</Link> },
          { title: "Уведомления", "aria-current": "page" },
        ]}
      />
      <Flex vertical gap={16} className="account-page notifications">
        <Flex align="center" justify="space-between" wrap gap={8}>
          <Flex align="center" gap={4}>
            <Button
              type="text"
              aria-label="Назад"
              icon={<ArrowLeft size={18} aria-hidden />}
              onClick={() => navigate("/profile", { replace: true })}
            />
            <h1>Уведомления</h1>
          </Flex>
          {student && items?.some((item) => !item.is_read) && (
            <Button
              loading={pending === "all"}
              disabled={pending !== null}
              onClick={() => markRead("all")}
            >
              Прочитать все
            </Button>
          )}
        </Flex>
        {error && (
          <Alert
            type="error"
            showIcon
            title={error}
            action={!items && <Button onClick={retry}>Повторить</Button>}
          />
        )}
        {!items && !error && <Spin />}
        {items?.length === 0 && <Empty description="Уведомлений пока нет" />}
        <Flex vertical gap={8}>
          {Array.from(days, ([day, group]) => (
            <section key={day}>
              <h2>
                {day === today
                  ? "Сегодня"
                  : day === yesterday
                    ? "Вчера"
                    : dateLabel.format(new Date(day)).replace(/\sг\.$/, "")}
              </h2>
              {group.map((item) =>
                item.is_read ? (
                  <article key={item.id} className="notification">
                    <NotificationContent item={item} />
                  </article>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    className="notification"
                    title="Отметить как прочитанное"
                    disabled={pending !== null}
                    onClick={() => markRead(item.id)}
                  >
                    <NotificationContent item={item} />
                  </button>
                ),
              )}
            </section>
          ))}
        </Flex>
      </Flex>
    </>
  );
}
