from test_student import client

def test_recommendations_keep(client):
    response=client.get('/api/v1/student/recommendations?debt_ids=1')
    assert response.status_code==200, response.text
    data=response.json()
    assert data['items'][0]['action']=='keep'
    assert data['items'][0]['retake']['id']==1
    assert data['total_weight']==19
    assert data['unassigned_debt_ids']==[]

def test_recommendations_transfer_and_ownership(client):
    response=client.get('/api/v1/student/recommendations?debt_ids=1&allow_transfer=true')
    assert response.status_code==200, response.text
    assert response.json()['items'][0]['action']=='keep'
    assert client.get('/api/v1/student/recommendations?debt_ids=2').status_code==404
    assert client.get('/api/v1/student/registrations').json()[0]['day_retake_id']==1
